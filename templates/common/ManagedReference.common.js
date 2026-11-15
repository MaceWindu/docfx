// Licensed to the .NET Foundation under one or more agreements.
// The .NET Foundation licenses this file to you under the MIT license.
var common = require('./common.js');
var classCategory = 'class';
var namespaceCategory = 'ns';

exports.transform = function (model) {

  if (!model) return null;

  langs = model.langs;
  var showAppliesTo = getAppliesToFrameworks(model).length > 0;
  // `_disableApiAppliesTo` hides the labels only: what differs in other frameworks is still shown, and
  // `data-applies-to`, which a framework picker and a framework PDF read, is still written.
  var appliesToOptions = { names: model._frameworkNames, hideFrameworks: !!model._disableApiAppliesToFrameworks, hideLabels: !!model._disableApiAppliesTo };
  // the picker labels frameworks as the page does
  if (model._enableApiAppliesToPicker && model._frameworkNames) model._frameworkNamesJson = JSON.stringify(model._frameworkNames);
  handleItem(model, model._gitContribute, model._gitUrlPattern);
  if (showAppliesTo) handleAppliesTo(model, null, appliesToOptions);
  else delete model.variants;
  if (showAppliesTo) handleInheritedMembers(model, appliesToOptions);
  // A type that frameworks build into assemblies of different names lists each of them. Set only then, so
  // that the model of every other page, such as one `docfx merge` or a hand-written file lists several for, stays as it is.
  if (showAppliesTo && model.assemblies && model.assemblies.length > 1) {
    model.assembliesText = model.assemblies.map(function (assembly) { return assembly + '.dll'; }).join(', ');
  }
  if (model.children) {
    model.children.forEach(function (item) {
      handleItem(item, model._gitContribute, model._gitUrlPattern);
      if (showAppliesTo) {
        handleAppliesTo(item, model, appliesToOptions);
        setVariantViews(item);
      }
      else delete item.variants;
      if (showAppliesTo) handleImplements(item, appliesToOptions);
    });
  }

  if (model.type) {
    switch (model.type.toLowerCase()) {
      case 'namespace':
        model.isNamespace = true;
        if (model.children) groupChildren(model, namespaceCategory);
        break;
      case 'class':
      case 'interface':
      case 'struct':
      case 'delegate':
      case 'enum':
        model.isClass = true;
        if (model.children) groupChildren(model, classCategory);
        model[getTypePropertyName(model.type)] = true;
        break;
      default:
        break;
    }
  }

  // A class lists the classes derived from it; an interface lists the types that implement it only when asked to,
  // as it changes the page of every interface.
  if (model._enableApiImplementingTypes && model.type && model.type.toLowerCase() === 'interface'
    && model.derivedClasses && model.derivedClasses.length > 0) {
    model.showImplementingTypes = true;
  }

  // The copies of the type list its children, such as the values of an enum, as the page does: grouped, and each
  // with what it applies to.
  if (showAppliesTo) setVariantViews(model, true);

  if (model.summary && !model.description) {
    model.description = model.summary.replace(/<.*?>/gi, '').replace(/(\r\n|\n|\r)/gm, ' ').trim();
  }

  return model;
}

exports.getBookmarks = function (model, ignoreChildren) {
  if (!model || !model.type || model.type.toLowerCase() === "namespace") return null;

  var bookmarks = {};

  if (typeof ignoreChildren == 'undefined' || ignoreChildren === false) {
    if (model.children) {
      model.children.forEach(function (item) {
        bookmarks[item.uid] = common.getHtmlId(item.uid);
        if (item.overload && item.overload.uid) {
          bookmarks[item.overload.uid] = common.getHtmlId(item.overload.uid);
        }
      });
    }
  }

  // Reference's first level bookmark should have no anchor
  bookmarks[model.uid] = "";
  return bookmarks;
}

exports.groupChildren = groupChildren;
exports.getTypePropertyName = getTypePropertyName;
exports.getCategory = getCategory;

// The units an item applies to: a framework, or `value:framework` when there is an axis such as EF Core.
function getAppliesToFrameworks(vm) {
  var units = [];
  (vm.appliesTo || []).forEach(function (group) {
    (group.frameworks || []).forEach(function (framework) {
      var unit = group.version ? group.version + ':' + framework : framework;
      if (units.indexOf(unit) < 0) {
        units.push(unit);
      }
    });
  });
  return units;
}

// One entry per value of the axis, or a single one without an axis, rendered by `partials/appliesTo`.
// Every field is set, so that mustache does not look one up on the enclosing item.
function getAppliesToGroups(vm, options) {
  return (vm.appliesTo || []).map(function (group, index) {
    var label = group.version ? (group.label || group.version) : "";
    var frameworks = label && options.hideFrameworks
      ? ""
      : (group.frameworks || []).map(function (framework) { return getFrameworkLabel(framework, options.names); }).join(', ');
    return { appliesToLabel: label, appliesToFrameworks: frameworks, appliesToIsFirst: index === 0 };
  });
}

function getFrameworkLabel(framework, names) {
  // the frameworks are written in lower case, a key of `_frameworkNames` as the site writes it
  for (var key in names || {}) {
    if (Object.prototype.hasOwnProperty.call(names, key) && key.toLowerCase() === framework.toLowerCase()) return names[key];
  }

  var match = /^netstandard(\d+\.\d+)$/.exec(framework);
  if (match) return '.NET Standard ' + match[1];

  match = /^netcoreapp(\d+\.\d+)$/.exec(framework);
  if (match) return '.NET Core ' + match[1];

  // .NET 5 and later are named by their major version, as Microsoft does: `net8.0` is .NET 8, and
  // `net8.0-windows10.0.19041.0` is .NET 8 for Windows 10.0.19041.0.
  match = /^net(\d+)\.(\d+)(?:-([a-z]+)([\d.]*))?$/i.exec(framework);
  if (match) {
    var name = '.NET ' + match[1] + (match[2] === '0' ? '' : '.' + match[2]);
    return match[3] ? name + ' for ' + getPlatformLabel(match[3]) + (match[4] ? ' ' + match[4] : '') : name;
  }

  match = /^net(\d)(\d)(\d)?$/.exec(framework);
  if (match) return '.NET Framework ' + match[1] + '.' + match[2] + (match[3] ? '.' + match[3] : '');

  return framework;
}

var platformLabels = { android: 'Android', browser: 'Browser', ios: 'iOS', maccatalyst: 'Mac Catalyst', macos: 'macOS', tizen: 'Tizen', tvos: 'tvOS', wasi: 'WASI', windows: 'Windows' };

function getPlatformLabel(platform) {
  var key = platform.toLowerCase();
  return Object.prototype.hasOwnProperty.call(platformLabels, key) ? platformLabels[key] : key.charAt(0).toUpperCase() + key.slice(1);
}

function handleAppliesTo(vm, parent, options) {
  // set to empty so that mustache does not look up the values of the enclosing type
  vm.appliesToData = "";
  vm.appliesToGroups = [];
  vm.showAppliesTo = false;
  vm.showAppliesToBadge = false;

  vm.variants = vm.variants || [];
  vm.variants.forEach(function (variant) {
    variant.appliesToData = getAppliesToFrameworks(variant).join(' ');
    variant.appliesToGroups = getAppliesToGroups(variant, options);
    // a field that does not differ must not be looked up on the item, which would repeat its value
    variant.summary = variant.summary || "";
    variant.remarks = variant.remarks || "";
    variant.syntax = variant.syntax || "";
    variant.inheritance = variant.inheritance || [];
    variant.example = variant.example || [];
    variant.exceptions = variant.exceptions || [];
    variant.seealso = variant.seealso || [];
    common.processSeeAlso(variant);
    variant.overridden = variant.overridden || "";
    // Overriding nothing where the API overrides is a difference too, which the declaration of the variant shows.
    variant.noOverridden = !!variant.noOverridden;
    variant.noInheritance = !!variant.noInheritance;
    // a part without a description must not show the description of the page, the summary of the API
    variant.exceptions.forEach(withDescription);
    if (variant.syntax) {
      // What is the same is left out, so a part the API has and the variant lacks, such as the return value of a
      // method that returns nothing in the variant's frameworks, is written empty: no type, or no parameters. The
      // declaration of the variant shows it, so neither is listed; the copy of the variant keeps that it has none.
      variant.syntax.noReturn = !!variant.syntax.return && !variant.syntax.return.type;
      if (variant.syntax.noReturn) variant.syntax.return = "";
      variant.syntax.noParameters = !!variant.syntax.parameters && variant.syntax.parameters.length === 0;
      // a declaration that is the same is left out when only a description of its parts differs
      variant.syntax.content = variant.syntax.content || [];
      variant.syntax.parameters = variant.syntax.parameters || [];
      variant.syntax.typeParameters = variant.syntax.typeParameters || [];
      variant.syntax.parameters.forEach(withDescription);
      variant.syntax.typeParameters.forEach(withDescription);
      if (variant.syntax.return) withDescription(variant.syntax.return);
      // the value is labelled as in the API's own section: a return value, until groupChildren names the value of
      // a member of a type as a field, property or event value
      setValue(variant.syntax, variant.syntax.return, "");
    }
  });
  // a flag rather than `variants.0`, which would make the first variant the context of what it encloses
  vm.hasVariants = vm.variants.length > 0;

  function withDescription(part) {
    part.description = part.description || "";
  }

  vm.primaryAppliesToData = "";
  vm.variantViews = [];

  var frameworks = getAppliesToFrameworks(vm);
  if (frameworks.length === 0) {
    return;
  }

  vm.appliesToData = frameworks.join(' ');
  vm.appliesToGroups = getAppliesToGroups(vm, options);
  if (options.hideLabels) {
    return;
  }
  if (!parent) {
    vm.showAppliesTo = true;
  } else if (frameworks.slice().sort().join(' ') !== getAppliesToFrameworks(parent).sort().join(' ')) {
    // A member is only marked when it differs from its type, or every member would carry the same badge.
    vm.showAppliesToBadge = true;
  }
}

// A member inherited, an interface implemented, or a class derived, in only some frameworks of the type, as a base
// type differs, is marked with them.
function handleInheritedMembers(model, options) {
  var inheritedIn = model.inheritedMembersAppliesTo || {};
  (model.inheritedMembers || []).forEach(function (member) {
    var appliesTo = Object.prototype.hasOwnProperty.call(inheritedIn, member.uid) ? inheritedIn[member.uid] : [];
    // set on every member, so that mustache does not look up the values of the type
    member.appliesToGroups = getAppliesToGroups({ appliesTo: appliesTo }, options);
    // for the picker, which dims what is not inherited in the selection, and a PDF of one framework, which leaves it out
    member.appliesToData = getAppliesToFrameworks({ appliesTo: appliesTo }).join(' ');
    member.showAppliesToBadge = !options.hideLabels && appliesTo.length > 0;
  });
  handleImplements(model, options);
  // an extension method that extends the type in only some of its frameworks, as the interface it extends is
  // implemented in only some
  var extendedIn = model.extensionMethodsAppliesTo || {};
  (model.extensionMethods || []).forEach(function (method) {
    var appliesTo = Object.prototype.hasOwnProperty.call(extendedIn, method.uid) ? extendedIn[method.uid] : [];
    method.appliesToGroups = getAppliesToGroups({ appliesTo: appliesTo }, options);
    method.showAppliesToBadge = !options.hideLabels && appliesTo.length > 0;
    // for the picker, which dims one the selection lacks: where it extends the type in only some frameworks, those,
    // else the frameworks it is declared in, which its reference carries
    method.appliesToData = getAppliesToFrameworks(appliesTo.length > 0 ? { appliesTo: appliesTo } : method).join(' ');
  });
  // in the order of the derived classes, which carry no uid
  var derivedIn = model.derivedClassesAppliesTo || [];
  (model.derivedClasses || []).forEach(function (derived, index) {
    var appliesTo = derivedIn[index] || [];
    derived.appliesToGroups = getAppliesToGroups({ appliesTo: appliesTo }, options);
    derived.appliesToData = getAppliesToFrameworks({ appliesTo: appliesTo }).join(' ');
    derived.showAppliesToBadge = !options.hideLabels && appliesTo.length > 0;
  });
  // The types that implement an interface are listed on its page where they can differ between frameworks
  // only, so that the page of any other interface stays as it is.
  if (model.type && model.type.toLowerCase() === 'interface' && model.derivedClasses && model.derivedClasses.length > 0) {
    model.showImplementingTypes = true;
  }
}

// An interface, or for a member an interface member, implemented in only some frameworks of the type or member.
function handleImplements(vm, options) {
  var implementedIn = vm.implementsAppliesTo || {};
  (vm.implements || []).forEach(function (implemented) {
    var appliesTo = Object.prototype.hasOwnProperty.call(implementedIn, implemented.uid) ? implementedIn[implemented.uid] : [];
    // set on every one, so that mustache does not look up the values of the type or member
    implemented.appliesToGroups = getAppliesToGroups({ appliesTo: appliesTo }, options);
    implemented.appliesToData = getAppliesToFrameworks({ appliesTo: appliesTo }).join(' ');
    implemented.showAppliesToBadge = !options.hideLabels && appliesTo.length > 0;
  });
}

// Each variant is also rendered as a whole, hidden until a framework it applies to is picked, or printed: a PDF of
// one framework needs it whether the site has the picker or not.
function setVariantViews(vm, isPage) {
  if (!vm.hasVariants || !vm.appliesToData) return;
  var kind = vm.type ? vm.type.toLowerCase() : "";
  // The page of a field or event, with `memberLayout: separatePages`, labels its value as a return value, as it
  // always has; a member on the page of its type has a section for it.
  var valueKind = isPage ? "" : kind;
  var inVariants = [].concat.apply([], vm.variants.map(getAppliesToFrameworks));
  vm.primaryAppliesToData = getAppliesToFrameworks(vm).filter(function (unit) { return inVariants.indexOf(unit) < 0; }).join(' ');
  if (isPage) {
    // A page lists its see-also links after its members, outside its content, so it swaps them on their own when a
    // variant has links of its own; the ids of a copy's headings end with the copy's suffix.
    vm.hasSeeAlsoVariants = vm.variants.some(function (variant) { return variant.seealso.length > 0; });
    vm.copySuffix = "";
  }
  vm.variantViews = vm.variants.map(function (variant, index) { return getVariantView(vm, variant, kind, valueKind, index); });
  // The title of a type that is a class in some frameworks and an interface in others names what is shown.
  vm.titleDiffers = !!isPage && vm.variantViews.some(function (view) { return !!view.inClass !== !!vm.inClass; });
}

// The value of a field, property or event is labelled as in the API's own section, not as a return value.
function setValue(syntax, value, kind) {
  value = value || "";
  syntax.fieldValue = kind === "field" ? value : "";
  syntax.propertyValue = kind === "property" || kind === "attachedproperty" ? value : "";
  syntax.eventType = kind === "event" || kind === "attachedevent" ? value : "";
  syntax.return = syntax.fieldValue || syntax.propertyValue || syntax.eventType ? "" : value;
}

// The API as it is in the frameworks of a variant: its own content, with what the variant records in place.
function getVariantView(vm, variant, kind, valueKind, index) {
  var view = {};
  for (var key in vm) {
    if (Object.prototype.hasOwnProperty.call(vm, key) && key !== 'variants' && key !== 'variantViews') view[key] = vm[key];
  }
  // headings of the copy must not repeat the ids of the API's own
  var suffix = '_variant' + (index + 1);
  view.id = vm.id + suffix;
  view.copySuffix = suffix;
  // nor the ids of what it lists, the values of an enum; the copy of another type shows none of its members
  view.children = kind === 'enum' && vm.children ? vm.children.map(function (child) { return withIdSuffix(child, suffix); }) : [];
  view.appliesToData = variant.appliesToData;
  view.variantViews = [];
  if (variant.summary) view.summary = variant.summary;
  if (variant.remarks) view.remarks = variant.remarks;
  ['inheritance', 'example', 'exceptions', 'seealso'].forEach(function (field) {
    if (variant[field].length > 0) view[field] = variant[field];
  });
  // A type that is an interface in the variant's frameworks and a class in the others, or the other way round, is
  // shown as what it is there: an interface has no base types, and lists the types that implement it.
  if (variant.noInheritance) {
    view.inheritance = [];
    view.inClass = false;
    view.inInterface = true;
    view.showImplementingTypes = !!(vm.derivedClasses && vm.derivedClasses.length > 0);
  } else if (kind === 'interface' && variant.inheritance.length > 0) {
    view.inClass = true;
    view.inInterface = false;
    view.showImplementingTypes = false;
  }
  if (variant.syntax) {
    var own = vm.syntax || {};
    var syntax = {
      // a variant leaves out a declaration that is the same, which the copy then takes from the API, unless the
      // variant has none of it: no parameters, or no return value, where the API has them
      content: variant.syntax.content.length > 0 ? variant.syntax.content : own.content,
      parameters: variant.syntax.parameters.length > 0 || variant.syntax.noParameters ? variant.syntax.parameters : (own.parameters || []),
      typeParameters: variant.syntax.typeParameters.length > 0 ? variant.syntax.typeParameters : (own.typeParameters || [])
    };
    // before groupChildren, which names the value of a member of a type, both still hold it as a return value
    setValue(syntax, variant.syntax.noReturn ? "" : variant.syntax.return || own.return, valueKind);
    view.syntax = syntax;
  }
  return view;
}

function withIdSuffix(item, suffix) {
  var copy = {};
  for (var key in item) {
    if (Object.prototype.hasOwnProperty.call(item, key)) copy[key] = item[key];
  }
  if (copy.id) copy.id = copy.id + suffix;
  if (copy.children) copy.children = copy.children.map(function (child) { return withIdSuffix(child, suffix); });
  return copy;
}

function groupChildren(model, category) {
  if (!model || !model.type) {
    return;
  }
  var typeChildrenItems = getDefinitions(category);
  var grouped = {};

  model.children.forEach(function (c) {
    if (c.isEii) {
      var type = "eii";
    } else {
      var type = c.type.toLowerCase();
    }
    if (!grouped.hasOwnProperty(type)) {
      grouped[type] = [];
    }
    // special handle for field
    if (type === "field" && c.syntax) {
      c.syntax.fieldValue = c.syntax.return;
      c.syntax.return = undefined;
    }
    // special handle for property
    if ((type === "property" || type === "attachedproperty") && c.syntax) {
      c.syntax.propertyValue = c.syntax.return;
      c.syntax.return = undefined;
    }
    // special handle for event
    if ((type === "event" || type === "attachedevent") && c.syntax) {
      c.syntax.eventType = c.syntax.return;
      c.syntax.return = undefined;
    }
    // what differs in other frameworks names the value as the member's own section does
    var valueKey = type === "field" ? "fieldValue" : type === "property" || type === "attachedproperty" ? "propertyValue" : type === "event" || type === "attachedevent" ? "eventType" : null;
    if (valueKey && c.syntax) {
      (c.variants || []).forEach(function (variant) {
        if (variant.syntax) {
          variant.syntax[valueKey] = variant.syntax.return;
          variant.syntax.return = "";
        }
      });
    }
    grouped[type].push(c);
  })

  var children = [];
  for (var key in typeChildrenItems) {
    if (typeChildrenItems.hasOwnProperty(key) && grouped.hasOwnProperty(key)) {
      var typeChildrenItem = typeChildrenItems[key];
      var items = grouped[key];
      if (items && items.length > 0) {
        var item = {};
        for (var itemKey in typeChildrenItem) {
          if (typeChildrenItem.hasOwnProperty(itemKey)) {
            item[itemKey] = typeChildrenItem[itemKey];
          }
        }
        item.children = items;
        children.push(item);
      }
    }
  }

  model.children = children;
}

function getTypePropertyName(type) {
  if (!type) {
    return undefined;
  }
  var loweredType = type.toLowerCase();
  var definition = getDefinition(loweredType);
  if (definition) {
    return definition.typePropertyName;
  }

  return undefined;
}

function getCategory(type) {
  var classItems = getDefinitions(classCategory);
  if (classItems.hasOwnProperty(type)) {
    return classCategory;
  }

  var namespaceItems = getDefinitions(namespaceCategory);
  if (namespaceItems.hasOwnProperty(type)) {
    return namespaceCategory;
  }
  return undefined;
}

function getDefinition(type) {
  var classItems = getDefinitions(classCategory);
  if (classItems.hasOwnProperty(type)) {
    return classItems[type];
  }
  var namespaceItems = getDefinitions(namespaceCategory);
  if (namespaceItems.hasOwnProperty(type)) {
    return namespaceItems[type];
  }
  return undefined;
}

function getDefinitions(category) {
  var namespaceItems = {
    "namespace":    { inNamespace: true,    typePropertyName: "inNamespace",    id: "namespaces" },
    "class":        { inClass: true,        typePropertyName: "inClass",        id: "classes" },
    "struct":       { inStruct: true,       typePropertyName: "inStruct",       id: "structs" },
    "interface":    { inInterface: true,    typePropertyName: "inInterface",    id: "interfaces" },
    "enum":         { inEnum: true,         typePropertyName: "inEnum",         id: "enums" },
    "delegate":     { inDelegate: true,     typePropertyName: "inDelegate",     id: "delegates" }
  };
  var classItems = {
    "constructor":      { inConstructor: true,      typePropertyName: "inConstructor",      id: "constructors" },
    "field":            { inField: true,            typePropertyName: "inField",            id: "fields" },
    "property":         { inProperty: true,         typePropertyName: "inProperty",         id: "properties" },
    "attachedproperty": { inAttachedProperty: true, typePropertyName: "inAttachedProperty", id: "attachedProperties" },
    "method":           { inMethod: true,           typePropertyName: "inMethod",           id: "methods" },
    "event":            { inEvent: true,            typePropertyName: "inEvent",            id: "events" },
    "attachedevent":    { inAttachedEvent: true,    typePropertyName: "inAttachedEvent",    id: "attachedEvents" },
    "operator":         { inOperator: true,         typePropertyName: "inOperator",         id: "operators" },
    "eii":              { inEii: true,              typePropertyName: "inEii",              id: "eii" }
  };
  if (category === 'class') {
    return classItems;
  }
  if (category === 'ns') {
    return namespaceItems;
  }
  console.err("category '" + category + "' is not valid.");
  return undefined;
}

function handleItem(vm, gitContribute, gitUrlPattern) {
  // get contribution information
  vm.docurl = common.getImproveTheDocHref(vm, gitContribute, gitUrlPattern);
  vm.sourceurl = common.getViewSourceHref(vm, null, gitUrlPattern);

  // set to null incase mustache looks up
  vm.summary = vm.summary || "";
  vm.description = vm.description || "";
  vm.remarks = vm.remarks || "";
  vm.conceptual = vm.conceptual || "";
  vm.syntax = vm.syntax || "";
  vm.implements = vm.implements || "";
  vm.example = vm.example || "";
  vm.seealso = vm.seealso || [];
  common.processSeeAlso(vm);

  // id is used as default template's bookmark
  vm.id = common.getHtmlId(vm.uid);
  if (vm.overload && vm.overload.uid) {
    vm.overload.id = common.getHtmlId(vm.overload.uid);
  }

  if (vm.supported_platforms) {
    vm.supported_platforms = transformDictionaryToArray(vm.supported_platforms);
  }

  if (vm.requirements) {
    var type = vm.type.toLowerCase();
    if (type == "method") {
      vm.requirements_method = transformDictionaryToArray(vm.requirements);
    } else {
      vm.requirements = transformDictionaryToArray(vm.requirements);
    }
  }

  if (vm && langs) {
    if (shouldHideTitleType(vm)) {
      vm.hideTitleType = true;
    } else {
      vm.hideTitleType = false;
    }

    if (shouldHideSubtitle(vm)) {
      vm.hideSubtitle = true;
    } else {
      vm.hideSubtitle = false;
    }
  }

  function shouldHideTitleType(vm) {
    var type = vm.type.toLowerCase();
    return ((type === 'namespace' && langs.length == 1 && (langs[0] === 'objectivec' || langs[0] === 'java' || langs[0] === 'c'))
      || ((type === 'class' || type === 'enum') && langs.length == 1 && langs[0] === 'c'));
  }

  function shouldHideSubtitle(vm) {
    var type = vm.type.toLowerCase();
    return (type === 'class' || type === 'namespace') && langs.length == 1 && langs[0] === 'c';
  }

  function transformDictionaryToArray(dic) {
    var array = [];
    for (var key in dic) {
      if (dic.hasOwnProperty(key)) {
        array.push({ "name": key, "value": dic[key] })
      }
    }

    return array;
  }
  if(vm.syntax.typeParameters) {
    vm.syntax.typeParameters.forEach(item => {
      item.description = item.description || "";
    });
  }
}
