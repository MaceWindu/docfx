# Config Reference

The `docfx.json` file indicates that the directory is the root of a docfx project.

> [!IMPORTANT]
> All relative paths specified in config file are relative to the location of `docfx.json`

```json
{
  "build": { },
  "metadata": { },
  "pdf": { }
}
```

## Global properties

## `rules`

Overrides default log message severity level. Key is the log code, supported values are `verbose`, `info`, `suggestion`, `warning`, `error`:

```json
{
  "rules": {
    "InvalidHref": "info"
  }
}
```

## `assemblyUids`

The assemblies whose APIs carry the assembly they are declared in as a component of their UID, separated
from the namespace qualified name by `::`. Use it when a single docfx project documents several assemblies
that share namespaces, which would otherwise produce colliding UIDs. Assemblies that are not listed are
left unchanged.

An array qualifies each assembly by its own name:

```json
{
  "assemblyUids": [ "MyLib", "MyLib.Ef8" ],
  "metadata": [
    { "src": [ "src/MyLib/MyLib.csproj" ],         "dest": "api/core" },
    { "src": [ "src/MyLib.Ef8/MyLib.Ef8.csproj" ], "dest": "api/ef8" }
  ]
}
```

`MyLib.Widget` from `MyLib.dll` gets the UID `MyLib::MyLib.Widget` and the same type name from
`MyLib.Ef8.dll` gets `MyLib.Ef8::MyLib.Widget`, so each keeps its own page, TOC entry and cross
references. In the output file name the `::` becomes `--`, as `:` is not a legal file name character:
`MyLib--MyLib.Widget.html`.

An object names the component to use instead, where `null` means the assembly's own name:

```json
{
  "assemblyUids": {
    "MyLib": null,
    "MyLib.Ef8": "Ef8"
  }
}
```

A component may contain letters, digits, underscores and dashes, separated by dots, e.g. `MyLib.Tools`,
`my-lib` or `net8.0`. Unlike a namespace, it may start with a digit, and it is never displayed as part of
a namespace — see [`assemblyLabel`](#assemblylabel) for how the assembly is shown.

**It is a project level setting, not a per `metadata` entry one, and it has to be.** An entry mints UIDs
not only for the APIs it documents but also for the APIs it *references*, and those must come out
identical to the UIDs produced by the entry that documents them, or the links break — so every entry has
to agree on which assemblies are qualified. Declaring the same assembly twice with different components is
reported as an `InvalidAssemblyUid` warning and the first one wins.

Only affects the `docfx metadata` stage. See
[Assemblies that share namespaces](../docs/dotnet-api-docs.md#assemblies-that-share-namespaces).

## `build`

Configuration options that are applied for `docfx build` command:

```json
{
  "build": {
    "content": ["**/*.{md|yml}"],
    "resource": ["**/media/**"],
    "globalMetadata": {
      "_appTitle": "My App"
    }
  }
}
```

### `content`

Specifies an array of content files to include in the project. Supports [File Mappings](#file-mappings)

```json
{
  "build": {
    "content": ["**/*.{md,yml}"]
  }
}
```

### `resource`

Specifies an array of resource files to include in the project. Supports [File Mappings](#file-mappings).

```json
{
  "build": {
    "resource": ["**/*.png"]
  }
}
```

### `overwrite`

Contains all the conceptual files that contain yaml headers with `uid` values and is intended to override the existing metadata `yml` files. Supports [File Mappings](#file-mappings).

### `xref`

Specifies the urls of xrefmap used by content files. Currently, it supports following scheme: http, https, file.

### `dest`

Specifies the output folder of the generated metadata files relative to `docfx.json` directory.
Command line --output argument prepends this value.

### `output`

Defines the output folder of the generated build files.
Command line --output argument override this value.

### `globalMetadata`

Contains metadata that will be applied to every file, in key-value pair format. For example, you can define `"_appTitle": "This is the title"` in this section, and when applying template `default`, it will be part of the page title as defined in the template.

```json
{
  "build": {
    "globalMetadata": {
      "_appTitle": "DocFX website",
      "_enableSearch": "true"
    }
  }
}
```

See [Predefined Metadata](#predefined-metadata) section for a list of predefined metadata.

### `globalMetadataFiles`

Set [`globalMetadata`](#globalmetadata) from external files.

```json
{
  "build": {
    "globalMetadataFiles":  ["global1.json", "global2.json"]
  }
}
```
### `fileMetadata`

Specifies metadata associated with a particular file in order of metadata name, file [glob patterns](#glob-patterns) and metadata value:

```json
{
  "build": {
    "fileMetadata": {
        "priority": {
            "**.md": 2.5,
            "spec/**.md": 3
        },
        "keywords": {
            "obj/docfx/**": ["API", "Reference"],
            "spec/**.md": ["Spec", "Conceptual"]
        },
        "_noindex": {
            "articles/**/article.md": true
        }
    }
  }
}
```

See [Predefined Metadata](#predefined-metadata) section for a list of predefined metadata.


### `fileMetadataFiles`

Set [`fileMetadata`](#filemetadata) from external files.

```json
{
  "build": {
    "fileMetadataFiles": ["file1.json", "file2.json"],
  }
}
```

### `template`

The templates applied to each file in the documentation. Specify a string or an array. The latter ones will override the former ones if the name of the file inside the template collides. If omitted, the embedded `default` template will be used.

Templates are used to transform YAML files generated by `docfx` to human-readable pages. A page can be a markdown file, an html file or a plain text file. Each YAML file will be transformed to one page and be exported to the output folder preserving its relative path to `src`. For example, if pages are in HTML format, a static website will be generated in the output folder.

```json
{
  "build": {
    "template": "custom",
  }
}
```

```json
{
  "build": {
    "template": ["default", "my-custom-template"],
  }
}
```

> [!NOTE]
> Docfx provides several builtin has embedded templates: `default`, `default(zh-cn)`, `statictoc` and `common`.
> Please avoid using these as template folder name.

### `theme`

The themes applied to the documentation. Theme is used to customize the styles generated by `template`. It can be a string or an array. The latter ones will override the former ones if the name of the file inside the template collides. If omitted, no theme will be applied, the default theme inside the template will be used.

Theme is to provide general styles for all the generated pages. Files inside a theme will be generally copied to the output folder. A typical usage is, after YAML files are transformed to HTML pages, well-designed CSS style files in a Theme can then overwrite the default styles defined in template, e.g. `main.css`.

### `postProcessors`

Specify PostProcessor array.
Built-in HtmlProcessor is automatically added by default.

### `debug`

Run in debug mode. With debug mode, raw model and view model will be exported
automatically when it encounters error when applying templates.

### `debugOutput`

The output folder for files generated for debugging purpose when in debug mode.

### `exportRawModel`

If set to true, data model to run template script will be extracted in `.raw.json` extension.

### `rawModelOutputFolder`

Specifies the output folder for the raw model. If not set, the raw model will appear in the same folder as the output documentation.

### `exportViewModel`

If set to true, data model to apply template will be extracted in `.view.json` extension.

### `viewModelOutputFolder`

Specifies the output folder for the view model. If not set, the view model will appear in the same folder as the output documentation.

### `dryRun`

If set to true, the template will not be applied to the documents. This option is always used with `--exportRawModel` or `--exportViewModel` so that only raw model files or view model files will be generated.

### `maxParallelism`

Sets the max parallelism. Setting 0 (default) is the same as setting to the count of CPU cores.

### `markdownEngineProperties`

Sets the parameters for the markdown engine, value is a JSON object.

For example.
It can enable additional `FootNotes` markdig extensions with following settings.

```json
{
  "build": {
    "markdownEngineProperties": {
      "markdigExtensions": [
        "FootNotes"
      ]
    }
  }
}
```

List of available built-in markdig extensions are available at [this URL](https://github.com/xoofx/markdig/blob/master/src/Markdig/MarkdownExtensions.cs#L552-L668).

### `customLinkResolver`

Set the name of the `ICustomHrefGenerator` derived class.

### `groups`

Specifies the output folder and metadata of specified group name.

```json
"groups": {
  "v1": {
    "dest": "output_dir_v1",
    "moniker_range": "v1"
  }
}
```

All files of the same content [group](#group) are built together, into the output folder defined
by `dest`. Any other key of a group, such as `moniker_range`, is applied as metadata to every file
built in that group, overriding global metadata and being overridden by file metadata.

See [multiple versions and languages](../docs/versioning.md) for more information.

### `sitemap`

Specifies the options for generating [sitemap.xml](https://www.sitemaps.org/protocol.html) file:

```json
{
  "build": {
    "sitemap":{
        "baseUrl": "https://dotnet.github.io/docfx",
        "priority": 0.1,
        "changefreq": "monthly",
        "fileOptions":{
            "**/api/**.yml": {
                "priority": 0.3,
                "lastmod": "2001-01-01",
            },
            "**/GettingStarted.md": {
                "baseUrl": "https://dotnet.github.io/docfx/conceptual",
                "priority": 0.8,
                "changefreq": "daily"
            }
        }
    }
  }
}
```

Generated sitemap.xml:

```xml
<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://dotnet.github.io/docfx/api/System.String.html</loc>
    <lastmod>2001-01-01T00:00:00.00+08:00</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>https://dotnet.github.io/docfx/conceptual/GettingStarted.html</loc>
    <lastmod>2017-09-21T10:00:00.00+08:00</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>https://dotnet.github.io/docfx/ReadMe.html</loc>
    <lastmod>2017-09-21T10:00:00.00+08:00</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.1</priority>
  </url>
</urlset>
```

#### `baseUrl`

Specifies the base url for the website to be published. It MUST begin with the protocol (such as http) and end with a trailing slash. For example, `https://dotnet.github.io/docfx/`. If the value is not specified, sitemap.xml will NOT be generated.

#### `lastmod`

Specifies the date of last modification of the file. If not specified, docfx automatically set the value to the time the file is built.

#### `changefreq`

Specifies the value of [changefreq](https://www.sitemaps.org/protocol.html#changefreqdef) in sitemap.xml. Valid values are `always`, `hourly`, `daily`, `weekly`, `monthly`, `yearly`, `never`. If not specified, the default value is `daily`

#### `priority`

Specifies the value of [priority](https://www.sitemaps.org/protocol.html#prioritydef) in sitemap.xml. Valid values between `0.0` and `1.0`. If not specified, the default value is `0.5`

#### `fileOptions`

This property can be used when some specific files have different sitemap settings. It is a set of key-value pairs, where key is the [glob patterns](#glob-patterns) for input files, and value is the sitemap options. Order matters and the latter matching option overwrites the former ones.

### `disableGitFeatures`

Disable fetching Git related information for articles. Set to `true` if fetching Git related information is slow for huge Git repositories. Default value is `false`.

## `metadata`

Configuration options that are applied for `docfx metadata` command:

```json
{
  "metadata": [
    {
      "src": [
        {
          "files": ["**/*.csproj"],
          "exclude": [ "**/bin/**", "**/obj/**" ],
          "src": "../src"
        }
      ],
      "dest": "api"
    }
  ]
}
```

### `src`

Specifies the source projects using [File Mappings](#file-mappings).

### `output`

Specifies the output folder of the generated metadata files relative to `docfx.json` directory. The `docfx metadata --output <outdir>` command line argument overrides this value.

### `outputFormat`

Specifies the generated output file format.

- `mref` (default): output as ManagedReference YAML files.
- `apiPage`: Output as ApiPage YAML files.
- `markdown`: Output as common-mark compliant markdown file.

### `dest`

Specifies the output folder of the generated metadata files relative to `docfx.json` directory.  The `docfx metadata --output <outdir>` command line argument prepends this value.

### `shouldSkipMarkup`

If set to true, DocFX would not render triple-slash-comments in source code as markdown.

### `references`

Specify additinal assembly reference files.
This setting is used when generating metadata from DLLs or source files.
Solution or project file-based metadata generation does not use this property.

### `filter`

Specifies the filter configuration file, please go to [How to filter out unwanted apis attributes](../tutorial/howto_filter_out_unwanted_apis_attributes.md) for more details.

### `disableDefaultFilter`

Disables the default filter configuration file.

### `disableGitFeatures`

Disables generation of view source links.

### `sourceLinkExclude`

Hides **View Source** links for matching **source document paths**, without removing APIs or their documentation. Defaults to `[]` (no additional exclusions).

| Input to Docfx | Path matched |
| --- | --- |
| Source files or projects | The source file path supplied by the compiler |
| DLLs | The source document path recorded in the portable PDB, possibly from another build machine |

**These are path-string matches, not directory searches.** Docfx does not scan `obj` or require the source files to exist locally. Patterns are **not relative to `docfx.json` or `metadata.src`**, and do not match GitHub URLs.

For example, `**/ExampleGenerator/**` matches a PDB path such as `MyLibrary/obj/Release/net10.0/ExampleGenerator/Generated.g.cs`:

```json
{
  "metadata": [
    {
      "src": [{ "files": ["**/bin/Release/**/MyLibrary.dll"] }],
      "dest": "api",
      "sourceLinkExclude": [
        "**/ExampleGenerator/**"
      ]
    }
  ]
}
```

Use `/` in patterns; both `/` and `\` in document paths are supported. A leading `**/` matches any directory prefix. Matching uses the [file-mapping glob syntax](#glob-patterns), ignores case, and includes hidden directories.

A document is excluded if **any** pattern matches; these are not ordered include/exclude rules. Another non-excluded PDB document can still provide a partial type's link. API reference links are unchanged.

For source or project input, a partial type uses the last declaration remaining after applying these rules and the existing `obj` directory exclusion. This lets a type extended by a source generator link to its handwritten declaration. If every declaration is excluded, the source information is retained without a link. Relative `<code source="...">` includes continue to use their original source directory.

`metadata.src[].exclude` instead excludes **input files**, and `disableGitFeatures` disables all View Source links. This setting only applies your path rules; it does not classify generated code from attributes or comments, or verify URL availability. See the [examples](../docs/dotnet-api-docs.md#exclude-selected-view-source-links) for combining input exclusions with source-link rules.

### `codeSourceBasePath`

Specify the base directory that is used to resolve code source (e.g. `<code source="Example.cs">`).

### `properties`

Specifies an optional set of MSBuild properties used when interpreting project files. These are the same properties that are passed to msbuild via the `/property:name=value` command line argument.

```json
{
  "metadata": [
    {
      "properties": {
          "Configuration": "Debug"
      }
    }
  ]
}
```
> [!Note]
> MSBuild applies these properties to every project it loads, including the projects referenced by the ones being documented. To choose which framework of a multi-targeted project is documented, use [`targetFramework`](#targetframework) rather than the `TargetFramework` property, which also loads the projects it references for that framework; see [Projects that target multiple frameworks](../docs/dotnet-api-docs.md#projects-that-target-multiple-frameworks).

> [!Note]
> When generating metadata from source code files.
> Supported properties are limited to the following.
>   - `DefineConstants`
>   - `AllowUnsafeBlocks`
> If other properties are specified. These properties are ignored silently.

### `targetFramework`

The target framework to document projects at, e.g. `net8.0`. When it is not set, a project that targets multiple frameworks is documented at the first framework in its `TargetFrameworks`.

```json
{
  "metadata": [
    {
      "targetFramework": "net8.0"
    }
  ]
}
```

Unlike the `TargetFramework` property in [`properties`](#properties), it applies only to the projects this metadata item documents, so referenced projects keep their own target frameworks. It applies to project and solution input, not to assemblies or source files. A project that does not target the framework is documented at its default framework instead, with a `TargetFrameworkNotFound` warning. See [Projects that target multiple frameworks](../docs/dotnet-api-docs.md#projects-that-target-multiple-frameworks).

- **Matching.** A framework is matched case-insensitively, with its platform, and with its platform version when it gives one: `net8.0` does not select `net8.0-windows`, nor the reverse; `net8.0-windows` selects `net8.0-windows10.0.19041.0`, and so does `net8.0-windows10.0.19041`, while `net8.0-windows10.0.22621.0` does not. A framework the project names exactly wins; otherwise, when `targetFramework` leaves the platform version out and a project targets several versions of the platform, the first one its `TargetFrameworks` lists is documented. A framework family without a version, such as `net` or `netstandard`, selects no framework. A value that cannot be a single framework is an `InvalidTargetFramework` error, and the metadata item is not documented, unless it has no project or solution input, which the option does not apply to: a list such as `net8.0;netstandard2.0`, a dash without a platform such as `net8.0-`, or a platform version that is not a version, such as `net8.0-windows10.0.19041.O`.
- **How a project's framework is known.** MSBuild says it: a project that targets several frameworks is loaded once per framework, under the framework's name, and a project that targets a single framework is loaded for the `TargetFramework` it sets; a non-SDK project, for which the workspace names no framework, is evaluated, also when its file name ends in parentheses, as `Foo(Legacy).csproj` does. Where that name does not say enough, the project is evaluated with `dotnet msbuild`: an alias in `TargetFrameworks`, such as `modern`, is selected by itself or by the framework it stands for, and a framework that leaves out its platform version, such as `net8.0-windows`, stands for the version the SDK gives it, here `net8.0-windows7.0`. It is evaluated as the workspace loaded it: for the framework only when its `TargetFrameworks` lists it, so that a `Directory.Build.props` sees the same `TargetFramework`; with the SDK the workspace loaded it with, the one a `global.json` selects for the project docfx opened (a project first loaded as a reference of another has that project's), from the `dotnet` of a `DOTNET_ROOT` first, which must be the .NET SDK 8.0.100 or later for the `-getProperty` switch docfx reads the properties with; and with the MSBuild properties of [`properties`](#properties), read as escaped as the workspace reads them (`%3B` is a `;`), but not the switches of a `Directory.Build.rsp`, which the workspace does not read either. The SDK an MSBuild that runs docfx, as an `Exec` task does, has located does not change it. A project MSBuild cannot evaluate, or whose evaluation does not end within two minutes, is documented as it is, and reported as a project that does not target the framework is, with the reason in the message: with a `TargetFrameworkNotFound` warning, or as information for a project of a solution.
- **Solutions.** For the projects of a solution, which commonly holds analyzers, tools and tests that target other frameworks, a project that does not target the framework is logged as information. The warning is logged for each solution none of whose projects is known to target the framework, unless an earlier solution already reported all of them. A project that a listed solution also holds is reported once, as a project `src` lists.
- **Conflict.** For project and solution input, setting `targetFramework` together with the `TargetFramework` or `TargetFrameworks` property in `properties` logs a `ConflictingTargetFramework` warning.

### `targetFrameworks`

The target frameworks to document together, or `"*"` for every framework a project targets. Each API gets one page, whose `appliesTo` lists the frameworks it exists in. The first framework listed provides the content of an API that exists in several. Where another framework differs, such as a different signature or summary, the differences are recorded under `variants` in the generated YAML (a declaration that differs comes with its parameters, type parameters and return value only where those differ too), and implemented interfaces, inherited members, extension methods, derived classes and assemblies are combined. A member inherited in only some frameworks, as the base type differs, is listed with them under `inheritedMembersAppliesTo`, an interface a type, or an interface member a member, implements in only some of its frameworks under `implementsAppliesTo`, an extension method that extends a type in only some of its frameworks, as the interface it extends is implemented in only some, under `extensionMethodsAppliesTo`, and a class that derives from a type, or implements an interface, in only some of its frameworks under `derivedClassesAppliesTo`; each is marked with them on the page, and the page of an interface then lists the types that implement it. In the YAML each of these maps a UID to its frameworks; in the model templates get, `derivedClassesAppliesTo` is a list with an entry per class of `derivedClasses`, in its order.

```json
{
  "metadata": [
    {
      "targetFrameworks": [ "net8.0", "netstandard2.0" ]
    }
  ]
}
```

It cannot be combined with [`targetFramework`](#targetframework), which takes precedence: it is then ignored, with a `ConflictingTargetFramework` warning, whatever its values. More than one framework is only supported by the `mref` output format. A project is documented only for the listed frameworks it targets, with a `TargetFrameworkNotFound` warning for the others. For the projects of a solution that is logged as information, and the warning is logged only when no project of the solution targets any of the frameworks. A project is matched as with `targetFramework`, by what MSBuild says; one MSBuild cannot evaluate is not documented, and reported as a framework it lacks is: a `TargetFrameworkNotFound` warning, or information for a project of a solution. A project whose `net8.0-windows` MSBuild evaluates to a version no other project names keeps that name, and so does one MSBuild cannot evaluate, which is reported with the warning. A platform version is the same however it is written: `net8.0-windows7` and `net8.0-windows7.0` are one framework, named as the first project names it. With `"*"`, a framework is named as the project writes it (`net8.0-windows`), and an alias in `TargetFrameworks` by the framework it stands for; a project's `net8.0-windows` is another project's `net8.0-windows7.0` when MSBuild evaluates it to that version. Frameworks are written in lower case, however the projects and the list spell them.

Documentation that one framework has and another lacks is not a difference: some framework reference assemblies ship without documentation, so text inherited from them is often missing for older frameworks. The framework that has it provides it, down to the description of a parameter, also of a variant's parameter of the same name and type, or of a return or property value of the same type. Nor is documentation that differs only in whitespace, such as line breaks and indentation, or the line a paragraph or list tag is written on, though a space between two words is part of the text, or a declaration that lists the same implemented interfaces in another order.

An API is identified by its UID alone. A type that the project defines in some frameworks and takes from the framework in others, such as a polyfill of a type newer frameworks include, therefore gets one page, which applies to the frameworks that define it, and references to it link to that page in every framework, not to the framework's documentation where it comes from the framework.

### `defaultFramework`

The framework of [`targetFrameworks`](#targetframeworks) that provides the content of an API that exists in several, instead of the first one listed. Without an axis, it is also listed first in `appliesTo`; with one, the values are listed in the order of the axis. This is useful with `"*"`, where the order is that of the project's `TargetFrameworks`.

```json
{
  "metadata": [
    {
      "targetFrameworks": "*",
      "defaultFramework": "net8.0"
    }
  ]
}
```

A project that does not target it uses the framework nearest to it among those it targets, the way NuGet picks the assets of a package: the same kind of framework at the highest lower version first, such as `net6.0` for `net8.0`, then the highest .NET Standard it implements. Frameworks that cannot stand in for it follow in the order they first appear across the projects of the entry. If no project is documented for it, a `TargetFrameworkNotFound` warning is logged. Without `targetFrameworks` or [`axes`](#axes), or with a [`targetFramework`](#targetframework), which selects one framework, also for each value of an axis, there is nothing for it to choose from: it is ignored, whatever its value, with a `ConflictingTargetFramework` warning. So is [`variantIgnore`](#variantignore) when nothing is merged, without `axes`.

### `axes`

An axis besides the target framework along which the projects of this metadata item differ, such as the version of a dependency they are built against. Each project gets the first value whose `files` match it, relative to any `src` of the item that holds it, and the APIs that several values share get one page, which lists the frameworks it exists in for each value. The `default` value, or the first one, provides the content of an API that exists in several.

```json
{
  "metadata": [
    {
      "src": [ { "files": [ "src/MyLib.EF/*.csproj" ] } ],
      "axes": [
        {
          "name": "EF Core",
          "values": [
            { "id": "ef8", "label": "EF Core 8", "files": [ "**/MyLib.EF8.csproj" ] },
            { "id": "ef9", "label": "EF Core 9", "files": [ "**/MyLib.EF9.csproj" ] }
          ],
          "default": "ef9"
        }
      ]
    }
  ]
}
```

One axis is supported. The `id` of a value has no `:` or whitespace, as pages name a value and framework together as `ef9:net8.0`, separated by spaces. Without [`targetFrameworks`](#targetframeworks), every framework of each project is documented, or with [`targetFramework`](#targetframework), that one framework for each value: as without an axis, a project that does not target it is documented at its default framework, with a `TargetFrameworkNotFound` warning. A project that matches no value is reported as an `InvalidAxis` error and not documented, before a framework is selected, so whether it targets `targetFramework` is neither reported nor counted toward its solution; for the projects of a solution, which commonly holds tools and tests that are not built against the dependency, that is logged as information. A value no project matches logs an `AxisValueNotFound` warning: its `files` patterns are matched against the path of a project relative to a `src` folder that holds it, so a path that leaves every `src` folder, such as `../Lib/Lib.EF8.csproj`, matches nothing. Value ids are told apart in any case: two that differ only in case are an error, and `default` names a value in any case. An `axes` that cannot be used, such as one whose `default` is no value, is an `InvalidAxis` error, and the metadata item is not documented.

Pages show each value with its frameworks, as in `Applies to: EF Core 8 (.NET 8), EF Core 9 (.NET 8)`; [`_disableApiAppliesToFrameworks`](#_disableapiappliestoframeworks) leaves the frameworks out.

A value can stand for a moniker of the [moniker sections](../docs/versioning.md#write-version-specific-content-with-monikers) of conceptual pages with `moniker`, such as `{ "id": "ef9", "label": "EF Core 9", "files": [ "**/MyLib.EF9.csproj" ], "moniker": "ef9" }`, so that one choice of the reader shows both the API and the articles for it, as [`_enableApiAppliesToPicker`](#_enableapiappliestopicker) describes, and a PDF with [`pdfAxisValue`](../docs/pdf.md#pdfaxisvalue) prints the sections of that moniker only. A value stands for no moniker unless it names one, whatever its `id`. A `moniker` is a moniker name as the moniker selector lists it, letters, digits, `.`, `_` and `-`, and two values of an axis cannot have the same one: either is an `InvalidAxis` error.

### `variantIgnore`

The kinds of difference between the frameworks of [`targetFrameworks`](#targetframeworks) that are not recorded as variants, besides those never recorded (documentation one framework lacks, whitespace, the order of interfaces, the attributes of parameters and return values, which pages do not show, and what only the declaration in Visual Basic or the attribute data says, as pages show the declaration in C#). Nothing else is ignored by default.

The values are read in any case.

- `attributes`: the attribute lines of the declaration of an API.
- `documentation`: summaries, remarks, examples, descriptions, exceptions and see-also links.
- `inheritdoc`: the same, between two frameworks that both inherit the summary of an API: through an `inheritdoc` of the whole comment before any summary of its own (it expands in its place, and the first summary is the one shown), or one that is all its summary holds, or as an override or interface implementation without a comment of its own. An `inheritdoc` in the remarks or a parameter description leaves the summary the API's own, and a framework with text of its own is compared as usual, so it is never shown another framework's text. Text inherited from the framework, such as that of a `DbDataReader` override, is often worded differently in each framework.

```json
{
  "metadata": [
    {
      "targetFrameworks": "*",
      "variantIgnore": [ "attributes", "inheritdoc" ]
    }
  ]
}
```

Without `targetFrameworks` or [`axes`](#axes) nothing is merged, so it is ignored, with a `ConflictingTargetFramework` warning.

### `noRestore`

Do not run `dotnet restore` before building the projects. Use this option when the projects have already been restored.

By default, docfx restores projects automatically and stops metadata generation if restore fails.

### `categoryLayout`

Specifies how categories in TOC are organized:

- `flattened` (default): Renders the namespaces as a plain label.
- `nested`: Renders the categories in a nested tree form.
- `none`: Don't render category labels.

> [!NOTE]
> This setting is valid when using `apiPage` or `markdown` output format. `mref` format don't support categories.

### `namespaceLayout`

Specifies how namespaces in TOC are organized:

- `flattened` (default): Renders namespaces as a single flat list.
- `nested`: Renders namespaces in a nested tree form.

For `mref` output, local namespace references are resolved by UID during the build, using generated API pages, other build inputs, or configured xref maps. Unresolved namespaces are rendered as plain text. This applies to both source and assembly inputs; external namespace URLs are unchanged.

### `memberLayout`

Specifies how member pages are organized:

- `samePage` (default): Places members in the same page as their containing type.
- `separatePages`: Places members in separate pages.

### `allowCompilationErrors`

When enabled, continues documentation generation in case of compilation errors.

### `enumSortOrder`

Specifies how enum members are sorted:

- `alphabetic` (default): Sort enum members in alphabetic order.
- `declaringOrder`: Sort enum members in the order as they are declared in the source code.

### `includePrivateMembers`

Specifies whether private or internal APIs are included in the generated docs. The default value is `false`.

### `includeExplicitInterfaceImplementations`

Specifies whether explicit interface implementations are included in the generated docs. The default value is `false`.

### `globalNamespaceId`

Specify the name to use for the global namespace. The default value is an empty string.

### `assemblyUidOverride`

The assembly component to use in the UIDs of the assemblies documented by this entry, instead of their
assembly name.

Use it **only** when several entries document assemblies that share an *assembly name* and so cannot be
told apart by name — most often per target version builds of one project, which share an `AssemblyName`
and differ only by target framework:

```json
{
  "assemblyUids": [ "MyLib" ],
  "metadata": [
    {
      "src": [ "src/MyLib/MyLib.csproj" ],
      "dest": "api/core"
    },
    {
      "src": [ "src/MyLib.Ef/MyLib.Ef.Ef8.csproj" ],
      "dest": "api/ef8",
      "assemblyUidOverride": "Ef8"
    },
    {
      "src": [ "src/MyLib.Ef/MyLib.Ef.Ef9.csproj" ],
      "dest": "api/ef9",
      "assemblyUidOverride": "Ef9"
    }
  ]
}
```

Both `MyLib.Ef` projects build `MyLib.Ef.dll`, so qualifying by assembly name cannot give them different
components.

The override has two limits, both following from the fact that it names an *entry* rather than an
assembly:

- **Other entries cannot see it.** An entry referencing `MyLib.Ef.dll` has no way to know whether you
  meant `Ef8` or `Ef9`, so its references come out unqualified and silently render without a link. To give
  those references somewhere to go, also give the assembly a component in
  [`assemblyUids`](#assemblyuids), naming the version they should point at. The two settings compose,
  because the override only applies to the assemblies its own entry documents — see
  [Nominate a default version for links from
  elsewhere](../docs/dotnet-api-docs.md#nominate-a-default-version-for-links-from-elsewhere).
- **It does not disambiguate within one entry.** All the assemblies an entry documents get the same
  component, so if one entry compiles two assemblies with the same name — a glob matching several target
  framework folders, for instance — they still collide.

See [Assemblies that share namespaces](../docs/dotnet-api-docs.md#assemblies-that-share-namespaces)
for a worked example.

### `assemblyLabel`

Specifies how the assembly of a namespace is shown, for assemblies listed in
[`assemblyUids`](#assemblyuids). Assemblies that are not listed there are unaffected.

| value | what a namespace looks like |
|---|---|
| `none` (default) | `MyLib` — the namespace alone |
| `shared` | `MyLib (MyLib.Ef8)`, but only for the namespaces more than one assembly of this entry declares |
| `suffix` | `MyLib (MyLib.Ef8)` for every namespace of a qualified assembly |
| `page` | `MyLib`, with `Assembly: MyLib.Ef8.dll` named on the page, the way type pages do |

The assembly is never part of the namespace itself: a page always names the namespace as it is declared in
the source, whatever this is set to. Only the UID carries the assembly.

`shared` compares the namespaces of its own `metadata` entry, so an entry documenting a single assembly never
labels anything. `"namespaceLayout": "nested"` is the alternative: it groups the namespaces of each qualified
assembly under a node naming that assembly, which needs no label at all.

See [Showing which assembly a namespace comes from](../docs/dotnet-api-docs.md#showing-which-assembly-a-namespace-comes-from)
for what each value renders.

## File Mappings

In the short-hand form, these filenames are resolved relative to the directory containing the `docfx.json` file:

```json
{
  "build": {
    "content": ["**/*.md", "TOC.yml"]
  }
}
```

In the expanded form, the `files` are resolved relative to `src` directory, or the directory containing the `docfx.json` file in absence of the `src` property:

```json
{
  "build": {
    "content": [
      {"files": "docs/**/*.md", "dest": "docs"},
      {"files": ["**/*.yml", "*.md"], "exclude": ["**/*Private*"], "src": "../api", "dest": "api" }
    ]
  }
}
```

### `files`

The file or file array, supports [glob patterns](#glob-patterns).

### `exclude`

The files to be excluded, supports [glob patterns](#glob-patterns).

### `src`

Specifies the source directory relative to the `docfx.json` directory, supports relative directory outside of the `docfx.json` directory such as `..`.

### `dest`

The folder name for the generated files.

### `group`

Assigns the files to a group, files of the same group are built together. The output folder and
metadata of each group is defined in [`groups`](#groups). See
[multiple versions and languages](../docs/versioning.md) for more information.

### `rootTocPath`

The root TOC path of the group, used as the navbar of the group.

### Glob Patterns

- `*`: Matches 0 or more characters in a single path portion.
- `?`: Matches 1 character in a sigle path portion.
- `**`: Matches 0 or more directories and subdirectories.
- `{}`: Expands the comma-delimited sections within the braces into a set.

## Predefined Metadata

These are the standard metadata predefined by docfx. They are supported by builtin templates and SHOULD be supported by 3rd-party templates:

### `_appTitle`

A string suffix appended to the title of every page.

### `_appName`

The name of the site displayed after the logo.

### `_appFooter`

The footer text. Shows Docfx's Copyright text if not specified.

### `_appLogoPath`

Logo file's path from output root. Will show DocFX's logo if not specified. Remember to add file to resource.

### `_appFaviconPath`

Favicon file's path from output root. Will show DocFX's favicon if not specified. Remember to add file to resource.

### `_enableSearch`

Indicate whether to show the search box on the top of page.

The search index leaves out an element with a `data-search-ignore` attribute, and everything in it, such as raw HTML in markdown that repeats what the page says elsewhere: `<div data-search-ignore>...</div>`.

### `_enableApiImplementingTypes`

Indicate whether the page of an interface lists the types that implement it, under "Derived", as the page of a class lists the classes derived from it. Off by default.

### `_enableNewTab`

Indicate whether to open a new tab when clicking an external link. (internal link always shows within the current tab)

### `_disableNavbar`

Indicate whether to show the navigation bar on the top of page.

### `_disableBreadcrumb`

Indicate whether to show breadcrumb on the top of page.

### `_disableToc`

Indicate whether to show table of contents on the left of page.

### `_disableAffix`

Indicate whether to show the affix bar on the right of page.

### `_disableContribution`

Indicate whether to show the `View Source` and `Improve this Doc` buttons.

### `_gitContribute`

Customize the `Improve this Doc` URL button for public contributors. Use `repo` to specify the contribution repository URL. Use `branch` to specify the contribution branch. Use `apiSpecFolder` to specify the folder for new overwrite files. If not set, the git URL and branch of the current git repository will be used.

### `_gitUrlPattern`

Choose the URL pattern of the generated link for `View Source` and `Improve this Doc`. Supports `github` and `vso` currently. If not set, DocFX will try speculating the pattern from domain name of the git URL.

### `_noindex`

File(s) specified are not returned in search results

### `_disableApiAppliesTo`

Do not show which target frameworks an API applies to on API pages built with [`targetFrameworks`](#targetframeworks): the `Applies to` line, and the marks of members, inherited members, implemented interfaces and derived classes that exist in fewer frameworks. What differs in other frameworks is still shown, and each API's frameworks are still recorded in the HTML as `data-applies-to`, so [`_enableApiAppliesToPicker`](#_enableapiappliestopicker) still works.

### `_disableApiAppliesToFrameworks`

On API pages built with [`axes`](#axes), show only the values of the axis an API applies to, such as `Applies to: EF Core 8, EF Core 9`, without their frameworks. Pages without an axis are not affected.

### `_frameworkNames`

The names to show for target frameworks on API pages built with [`targetFrameworks`](#targetframeworks), by framework in any case, in place of the name derived from it, such as `.NET Standard 2.0` for `netstandard2.0`, `.NET 8` for `net8.0`, or `.NET 8 for Windows 10.0.19041.0` for `net8.0-windows10.0.19041.0`.

```json
{
  "build": {
    "globalMetadata": {
      "_frameworkNames": { "netstandard2.0": "Any .NET" }
    }
  }
}
```

### `_enableApiAppliesToPicker`

In the `modern` template, adds dropdowns to the navigation bar of the pages whose table of contents has API pages built with [`targetFrameworks`](#targetframeworks): one for the target frameworks the table of contents lists and, with [`axes`](#axes), one for the values of the axis. They start at "All", which shows the pages as without the option. Once the reader picks a framework or value:

- each API shows its content for that selection: a variant replaces the content it differs in, and "In other frameworks" keeps only what differs within the selection: with only a value picked, what differs between the frameworks of that value, and with only a framework picked, what differs between the axis values built for it. When what is shown in place is a variant, rather than the API's own content, each other variant kept under "In other frameworks" is shown whole, as it is in its frameworks, since what its entry lists differs from the API's own content, which is hidden. A framework picked stands for the build that a project targeting it gets of the part of the docs the API is in, as NuGet picks the nearest framework of a package: that framework, when the part is built for it, else the nearest one it is built for, for each axis value, such as .NET Standard 2.0 for .NET 10 on the pages of a part built for .NET Standard 2.0 only. An API that build lacks does not exist in the selection: in a part built for .NET 8 and .NET Standard 2.0, an API only the .NET Standard 2.0 build has does not exist on .NET 8. The frameworks of a part are those of its entries in the table of contents, so a metadata item whose projects target different frameworks is read as one build of all of them. An extension method, which another part can declare, exists wherever a framework it is documented for can stand in.
- `Applies to` names what is shown: the framework that stands in for the selection, or with only a value picked, its frameworks.
- members that do not exist in the selection are dimmed and marked, and a page whose API does not exist in it says so. So are, dimmed, the types of a namespace page, the members a type lists with a page each, and the inherited members, implemented interfaces, derived classes and extension methods that exist in only some frameworks.
- the table of contents leaves out the APIs that do not exist in the selection, and the groups of only such APIs, except the page being read and its parents. An API that does not exist in the selection but has APIs below it that do, such as a namespace whose types exist in fewer frameworks than those of a namespace [`namespaceLayout: nested`](#namespacelayout) puts in it, stays as their heading, without a link to its page. So does the navigation bar, where the table of contents of an API is also that of the navigation bar.
- a value that stands for a moniker, with the `moniker` of an [`axes`](#axes) value, picks that moniker too, as the [moniker selector](../docs/versioning.md#selecting-a-moniker) does, so that the moniker sections of articles show for it; and picking a moniker in the moniker selector picks the value that stands for it, on every axis of the table of contents that has one. "All" leaves the moniker as it is: the moniker selector has no "All". A link that picks a value, such as `?ef-core=ef9`, picks its moniker too. On a page whose every moniker a value of the picker's axes stands for, the moniker selector is not shown: the picker shows the sections of the value picked.

The axis of a metadata item is written to its API table of contents, and to each of its top-level entries, which a table of contents that includes it keeps. A table of contents that includes the API of several metadata items, each with an axis of its own, offers on each page the axis of the part the page is in, and keeps a value for each axis; an API page of a part without an axis offers only the frameworks, and a page in none of them, such as an article beside them, offers only the frameworks, or the axis when there is one only. In a table of contents written by hand, quote an `appliesTo` or `axis` value that looks like a number, such as `version: "3.10"`: YAML reads `3.10` unquoted as the number 3.1, which the build uses as the text `3.1`, with an `UnquotedTocValue` warning. `docfx metadata` quotes such values itself. `appliesTo` and `axis` are [reserved names](../docs/table-of-contents.md#yaml-toc) of table of contents entries on every site, with this option or without it; with it, the pages of a table of contents with a value of another shape are without their table of contents, breadcrumb and next article.

The choice is kept across pages, per site, and a page shown again with the back button, or open in another tab, follows a choice made since, unless its address makes one. `?framework=net8.0` in a link picks a framework, and the axis name in lower case, with dashes between its letters and digits, picks a value, such as `?ef-core=ef9` (`?_axis=` for a name without letters or digits; a name the template already uses in the address, `framework`, `tabs` or `q`, gets `_axis` after it, such as `?tabs_axis=`, which no other name gives; names that differ only in letter case, or in which characters other than letters and digits are between the same runs of letters and digits, are one axis: `EF Core` and `ef-core` are one, `EFCore` is another). The choice of a link, the value of any axis of the table of contents it names included, carries on to the next pages when the link is followed, not when its page is reloaded or gone back to, which would undo a choice made since; on its own page it always wins over one made elsewhere, so that the link shows what it names whatever was picked before; picking in a dropdown on that page takes what that dropdown picks out of the address, and leaves the rest, such as the value of another axis, as it is. Where local storage is off, so that the browser has none to give, or refuses a pick, such as when it is full, a pick lasts until the page is left. A browser that blocks local storage outright, so that reading it fails, stops the template's scripts with or without this option. A framework or axis value that the table of contents does not list is ignored, whether it comes from a link or was kept from another part of the site, so that a typo, or a framework the site has no API for, does not empty the table of contents; a kept one stays kept, for the part of the site that lists it. Framework labels follow [`_frameworkNames`](#_frameworknames) on every page. With [`_disableNavbar`](#_disablenavbar), which leaves out the dropdowns, the option is off: a link or an earlier choice would otherwise pick a selection the reader cannot undo. Search and PDF output do not depend on this option. On any site with framework data, set or not, the search index leaves out the hidden per-framework copies of a page, so a search finds each API once: they are marked `data-search-ignore`, which the search index honours on every site, so any other element with it, such as raw HTML in markdown, is left out of the index too.
