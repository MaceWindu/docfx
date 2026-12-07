// Licensed to the .NET Foundation under one or more agreements.
// The .NET Foundation licenses this file to you under the MIT license.

using System.Diagnostics;
using System.Text.Json;
using System.Text.RegularExpressions;
using Docfx.Common;
using Docfx.Plugins;
using Microsoft.CodeAnalysis;
using Newtonsoft.Json.Linq;
using YamlDotNet.Serialization;

namespace Docfx.Dotnet;

/// <summary>
/// Provides access to a .NET API definitions and their associated documentation.
/// </summary>
public static partial class DotnetApiCatalog
{
    private static IDeserializer deserializer = new DeserializerBuilder().WithAttemptingUnquotedStringTypeDeserialization().Build();

    /// <summary>
    /// Generates metadata reference YAML files using docfx.json config.
    /// </summary>
    /// <param name="configPath">The path to docfx.json config file.</param>
    /// <returns>A task to await for build completion.</returns>
    public static Task GenerateManagedReferenceYamlFiles(string configPath)
    {
        return GenerateManagedReferenceYamlFiles(configPath, new());
    }

    /// <summary>
    /// Generates metadata reference YAML files using docfx.json config.
    /// </summary>
    /// <param name="configPath">The path to docfx.json config file.</param>
    /// <returns>A task to await for build completion.</returns>
    public static async Task GenerateManagedReferenceYamlFiles(string configPath, DotnetApiOptions options)
    {
        var consoleLogListener = new ConsoleLogListener();
        Logger.RegisterListener(consoleLogListener);

        try
        {
            var configDirectory = Path.GetDirectoryName(Path.GetFullPath(configPath));
            var config = JObject.Parse(await File.ReadAllTextAsync(configPath));
            if (config.TryGetValue("metadata", out var value))
            {
                Logger.Rules = config["rules"]?.ToObject<Dictionary<string, LogLevel>>();
                await Exec(
                    value.ToObject<MetadataJsonConfig>(NewtonsoftJsonUtility.DefaultSerializer.Value),
                    options,
                    configDirectory,
                    assemblyUids: config["assemblyUids"]?.ToObject<AssemblyUidConfig>(NewtonsoftJsonUtility.DefaultSerializer.Value));
            }
        }
        finally
        {
            Logger.Flush();
            Logger.PrintSummary();

            // Only the listener this call registered: an application that calls it may have registered its own.
            Logger.UnregisterListener(consoleLogListener);
        }
    }

    internal static async Task Exec(
        MetadataJsonConfig config,
        DotnetApiOptions options,
        string configDirectory,
        string outputDirectory = null,
        AssemblyUidConfig assemblyUids = null,
        CancellationToken cancellationToken = default)
    {
        var stopwatch = Stopwatch.StartNew();

        var originalGlobalNamespaceId = VisitorHelper.GlobalNamespaceId;
        var originalAssemblyUids = VisitorHelper.AssemblyUids;
        var originalAssemblyUidOverride = VisitorHelper.AssemblyUidOverride;
        var originalAssemblyUidOverrideAssemblies = VisitorHelper.AssemblyUidOverrideAssemblies;

        try
        {
            EnvironmentContext.SetBaseDirectory(configDirectory);

            // Whether an assembly is qualified is a property of the assembly, not of the metadata item that
            // documents it, which is why this is a project level setting: every item has to agree for the
            // references it makes into assemblies documented by another item to resolve.
            VisitorHelper.AssemblyUids = ValidateAssemblyUids(assemblyUids);
            ValidateAssemblyUidOverrides(config);

            foreach (var item in config)
            {
                VisitorHelper.GlobalNamespaceId = item.GlobalNamespaceId;
                EnvironmentContext.SetGitFeaturesDisabled(item.DisableGitFeatures);

                await Build(ConvertConfig(item, configDirectory, outputDirectory), options);
            }
        }
        finally
        {
            VisitorHelper.GlobalNamespaceId = originalGlobalNamespaceId;
            VisitorHelper.AssemblyUids = originalAssemblyUids;
            VisitorHelper.AssemblyUidOverride = originalAssemblyUidOverride;
            VisitorHelper.AssemblyUidOverrideAssemblies = originalAssemblyUidOverrideAssemblies;
            EnvironmentContext.Clean();
        }

        Logger.LogVerbose($".NET API done in {stopwatch.Elapsed}");

        async Task Build(ExtractMetadataConfig config, DotnetApiOptions options)
        {
            // as an invalid `targetFramework` is: the error has been logged, and nothing is documented
            if (config.InvalidAxes)
            {
                return;
            }

            // Both apply to what several frameworks or values of an axis merge into, which nothing else gives.
            if (!MergesFrameworks(config) && (config.DefaultFramework is not null || config.VariantIgnore is not VariantIgnore.None))
            {
                var unused = new[] { config.DefaultFramework is null ? null : "'defaultFramework'", config.VariantIgnore is VariantIgnore.None ? null : "'variantIgnore'" }.OfType<string>().ToList();
                var both = unused.Count > 1;
                var why = config.TargetFrameworks is null ? "which this metadata item does not set" : "and 'targetFramework' overrides 'targetFrameworks'";
                Logger.LogWarning(
                    $"{string.Join(" and ", unused)} {(both ? "apply" : "applies")} to 'targetFrameworks' and 'axes' only, {why}, so {(both ? "they are" : "it is")} ignored.",
                    code: WarningCodes.Metadata.ConflictingTargetFramework);
            }
            else if (config.DefaultFramework is not null && !UsesDefaultFramework(config))
            {
                // The values of an axis still merge, each at that one framework.
                Logger.LogWarning(
                    "'defaultFramework' chooses among the frameworks of 'targetFrameworks', and 'targetFramework' selects a single one, so it is ignored.",
                    code: WarningCodes.Metadata.ConflictingTargetFramework);
            }

            if (await Compile(config) is not { } compiled)
            {
                return;
            }

            var (assemblies, frameworks) = compiled;
            var documented = frameworks;

            // A single framework has nothing to merge, and its output must not differ from plain selection.
            if (frameworks?.Values.Distinct(StringComparer.OrdinalIgnoreCase).Skip(1).Any() != true)
            {
                frameworks = null;
            }

            // Named after what the entry sets, which with an axis alone is not `targetFrameworks`.
            var merged = config.Axis is not null ? "'axes'" : "'targetFrameworks' with more than one framework";

            if (frameworks is not null && config.OutputFormat is not MetadataOutputFormat.Mref)
            {
                Logger.LogError(
                    $"{merged} is only supported by the 'mref' output format, not '{config.OutputFormat}'.",
                    code: ErrorCodes.Metadata.TargetFrameworksNotSupported);
                return;
            }

            // Source files and assemblies have no target framework to say an API applies to.
            if (frameworks is not null && assemblies.Any(a => !frameworks.ContainsKey(a.compilation)))
            {
                Logger.LogError(
                    $"{merged} applies to project and solution input only. "
                    + "Document source files and assemblies in a metadata item of their own.",
                    code: ErrorCodes.Metadata.TargetFrameworksNotSupported);
                return;
            }

            // As the frameworks are ordered: `net8.0-windows` is documented by the project loaded as `net8.0-windows10.0.19041.0`.
            // Also for a single framework, where a mistyped default would otherwise go unnoticed.
            if (documented is { Count: > 0 } && UsesDefaultFramework(config) && config.DefaultFramework is { } defaultFramework &&
                !documented.Values.Any(unit => TargetFrameworkHelper.IsSameFramework(TargetFrameworkAxis.SplitUnit(unit).Framework, defaultFramework)))
            {
                Logger.LogWarning(
                    $"No project is documented for the default framework '{defaultFramework}', so the nearest framework each project targets provides the content.",
                    code: WarningCodes.Metadata.TargetFrameworkNotFound);
            }

            // `assemblyUidOverride` applies to the assemblies this metadata item documents, which are only
            // known once they are compiled. It stays constant for the whole item, so the parallel
            // API page generation can read it safely.
            VisitorHelper.AssemblyUidOverride = config.AssemblyUidOverride;
            VisitorHelper.AssemblyUidOverrideAssemblies = string.IsNullOrEmpty(config.AssemblyUidOverride)
                ? null
                : new HashSet<IAssemblySymbol>(assemblies.Select(a => a.symbol), SymbolEqualityComparer.Default);

            switch (config.OutputFormat)
            {
                case MetadataOutputFormat.Markdown:
                    CreatePages(WriteMarkdown, assemblies, config, options);

                    void WriteMarkdown(string outputFolder, string id, Build.ApiPage.ApiPage apiPage)
                    {
                        File.WriteAllText(Path.Combine(outputFolder, $"{id}.md"), Docfx.Build.ApiPage.ApiPageMarkdownTemplate.Render(apiPage));
                    }
                    break;

                case MetadataOutputFormat.ApiPage:
                    CreatePages(WriteYaml, assemblies, config, options);

                    void WriteYaml(string outputFolder, string id, Build.ApiPage.ApiPage apiPage)
                    {
                        var json = JsonSerializer.Serialize(apiPage, Docfx.Build.ApiPage.ApiPage.JsonSerializerOptions);
                        var obj = deserializer.Deserialize(json);
                        YamlUtility.Serialize(Path.Combine(outputFolder, $"{id}.yml"), obj, "YamlMime:ApiPage");
                    }
                    break;

                case MetadataOutputFormat.Mref:
                    CreateManagedReference(assemblies, config, options, frameworks);
                    break;
            }
        }
    }

    private static VariantIgnore ParseVariantIgnore(List<string> values)
    {
        var result = VariantIgnore.None;
        foreach (var value in values ?? [])
        {
            switch (value?.Trim().ToLowerInvariant())
            {
                case "attributes":
                    result |= VariantIgnore.Attributes;
                    break;
                case "documentation":
                    result |= VariantIgnore.Documentation;
                    break;
                case "inheritdoc":
                    result |= VariantIgnore.InheritedDocumentation;
                    break;
                default:
                    Logger.LogWarning(
                        $"Unknown 'variantIgnore' value '{value}'. The supported values are 'attributes', 'documentation' and 'inheritdoc'.",
                        code: WarningCodes.Metadata.InvalidVariantIgnore);
                    break;
            }
        }

        return result;
    }

    // Whether the metadata item merges several frameworks or values of an axis, which `targetFramework` makes it not
    // do unless it has an axis.
    private static bool MergesFrameworks(ExtractMetadataConfig config)
    {
        return (config.TargetFrameworks is not null && config.TargetFramework is null) || config.Axis is not null;
    }

    // Whether `defaultFramework` chooses among several frameworks, of which `targetFramework` leaves one, also with an
    // axis, whose values are then merged at that framework.
    private static bool UsesDefaultFramework(ExtractMetadataConfig config)
    {
        return config.DefaultFramework is not null && config.TargetFramework is null && MergesFrameworks(config);
    }

    // A UID ends up as a file name, an xref key and an HTML anchor, so the assembly component is
    // restricted to the characters that are safe in all three: letters, digits, underscores and dashes,
    // with dots as separators. Dashes are allowed because assembly names, which are the components in the
    // normal case, often contain them. Unlike a namespace, a segment may start with a digit, so both
    // `7zip.Net` style assembly names and `net8.0` style components work.
    [GeneratedRegex(@"^[A-Za-z0-9_\-]+(\.[A-Za-z0-9_\-]+)*$")]
    private static partial Regex AssemblyUidRegex();

    private const string AssemblyUidGrammar =
        "An assembly component may contain letters, digits, underscores and dashes, separated by dots, e.g. 'MyLib', 'MyLib.V2' or 'net8.0'.";

    private static bool IsValidAssemblyUid(string assemblyUid)
    {
        return !string.IsNullOrEmpty(assemblyUid) && AssemblyUidRegex().IsMatch(assemblyUid);
    }

    /// <summary>
    /// Drops invalid entries from the project level <c>assemblyUids</c> and makes lookups by assembly name
    /// case insensitive, as assembly names are.
    /// </summary>
    private static Dictionary<string, string> ValidateAssemblyUids(AssemblyUidConfig assemblyUids)
    {
        if (assemblyUids is null)
        {
            return null;
        }

        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        foreach (var (assemblyName, component) in assemblyUids)
        {
            if (string.IsNullOrWhiteSpace(assemblyName))
            {
                Logger.LogWarning("Ignoring 'assemblyUids' entry with an empty assembly name.", code: "InvalidAssemblyUid");
                continue;
            }

            // A null component means the assembly is qualified by its own name, so the name itself has to
            // be usable as a component. It is checked here rather than once per symbol, as the configured
            // name and the real one differ at most in casing.
            if (!IsValidAssemblyUid(component ?? assemblyName))
            {
                Logger.LogWarning(
                    component is null
                        ? $"Ignoring 'assemblyUids' entry '{assemblyName}', which cannot be used as an assembly component. {AssemblyUidGrammar}"
                        : $"Ignoring invalid assembly component '{component}' for assembly '{assemblyName}'. {AssemblyUidGrammar}",
                    code: "InvalidAssemblyUid");
                continue;
            }

            if (result.TryGetValue(assemblyName, out var existingComponent))
            {
                if (existingComponent != component)
                {
                    Logger.LogWarning(
                        $"Assembly '{assemblyName}' is mapped to both assembly component '{existingComponent}' and '{component}', '{existingComponent}' is used.",
                        code: "InvalidAssemblyUid");
                }
                continue;
            }

            result.Add(assemblyName, component);
        }

        return result;
    }

    /// <summary>
    /// Drops each metadata item's <c>assemblyUidOverride</c> if it isn't a usable assembly component.
    /// </summary>
    private static void ValidateAssemblyUidOverrides(MetadataJsonConfig config)
    {
        foreach (var item in config)
        {
            if (item.AssemblyUidOverride is not null && !IsValidAssemblyUid(item.AssemblyUidOverride))
            {
                Logger.LogWarning(
                    $"Ignoring invalid assembly component '{item.AssemblyUidOverride}'. {AssemblyUidGrammar}",
                    code: "InvalidAssemblyUid");
                item.AssemblyUidOverride = null;
            }
        }
    }

    private static ExtractMetadataConfig ConvertConfig(MetadataJsonItemConfig configModel, string configDirectory, string outputDirectory)
    {
        var projects = configModel.Src;
        var references = configModel.References;

        var outputFolder = Path.GetFullPath(Path.Combine(
            string.IsNullOrEmpty(outputDirectory) ? Path.Combine(configDirectory, configModel.Output ?? "") : outputDirectory,
            configModel.Dest ?? ""));

        var expandedFiles = GlobUtility.ExpandFileMapping(EnvironmentContext.BaseDirectory, projects);
        var expandedReferences = GlobUtility.ExpandFileMapping(EnvironmentContext.BaseDirectory, references);

        ExtractMetadataConfig.UseClrTypeNames = configModel?.UseClrTypeNames ?? false;

        // The patterns of an axis are relative to the same folders as the patterns that found the projects.
        var axis = TargetFrameworkAxis.Create(
            configModel?.Axes,
            (projects?.Items ?? []).Select(item => Path.GetFullPath(Path.Combine(EnvironmentContext.BaseDirectory, item.Src ?? ""))).Distinct());

        var targetFrameworks = configModel?.TargetFrameworks?
            .Where(framework => !string.IsNullOrWhiteSpace(framework))
            .Select(framework => framework.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() is { Count: > 0 } frameworks ? frameworks : null;

        var targetFramework = string.IsNullOrWhiteSpace(configModel?.TargetFramework) ? null : configModel.TargetFramework.Trim();

        return new ExtractMetadataConfig
        {
            ShouldSkipMarkup = configModel?.ShouldSkipMarkup ?? false,
            FilterConfigFile = configModel?.Filter is null ? null : Path.GetFullPath(Path.Combine(EnvironmentContext.BaseDirectory, configModel.Filter)),
            IncludePrivateMembers = configModel?.IncludePrivateMembers ?? false,
            IncludeExplicitInterfaceImplementations = configModel?.IncludeExplicitInterfaceImplementations ?? false,
            GlobalNamespaceId = configModel?.GlobalNamespaceId,
            AssemblyUidOverride = configModel?.AssemblyUidOverride,
            AssemblyLabel = configModel?.AssemblyLabel ?? default,
            MSBuildProperties = configModel?.Properties,
            TargetFramework = targetFramework,
            // An axis tells apart projects that would otherwise be documented as one, so every framework
            // of each of them is documented unless the framework or frameworks are given.
            TargetFrameworks = targetFrameworks ?? (axis is null || targetFramework is not null ? null : ["*"]),
            TargetFrameworksFromAxes = targetFrameworks is null && axis is not null && targetFramework is null,
            DefaultFramework = string.IsNullOrWhiteSpace(configModel?.DefaultFramework) ? null : configModel.DefaultFramework.Trim(),
            VariantIgnore = ParseVariantIgnore(configModel?.VariantIgnore),
            Axis = axis,
            InvalidAxes = axis is null && configModel?.Axes is { Count: > 0 },
            OutputFormat = configModel?.OutputFormat ?? default,
            OutputFolder = outputFolder,
            CodeSourceBasePath = configModel?.CodeSourceBasePath,
            DisableDefaultFilter = configModel?.DisableDefaultFilter ?? false,
            DisableGitFeatures = configModel?.DisableGitFeatures ?? false,
            SourceLinkFilter = new(configModel?.SourceLinkExclude),
            NoRestore = configModel?.NoRestore ?? false,
            CategoryLayout = configModel?.CategoryLayout ?? default,
            NamespaceLayout = configModel?.NamespaceLayout ?? default,
            MemberLayout = configModel?.MemberLayout ?? default,
            EnumSortOrder = configModel?.EnumSortOrder ?? default,
            AllowCompilationErrors = configModel?.AllowCompilationErrors ?? false,
            Files = expandedFiles.Items.SelectMany(static s => s.Files).ToList(),
            References = expandedReferences?.Items.SelectMany(static s => s.Files).ToList()
        };
    }
}
