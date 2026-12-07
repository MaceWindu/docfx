# Create PDF Files

Docfx can build PDF files from articles and API documentations.

> [!NOTE]
> This article applies to docfx 2.73.0 or greater and the modern site template.

## Enable PDF

To enable PDF for the whole site:

1. Set the `pdf` global metadata to `true` in `docfx.json`:

```json
{
  "build": {
    "globalMetadata": {
      "pdf": true
    }
  }
}
```

2. Run `docfx build` command to build the site. This command produces a site with a "Download PDF" button.

3. Run `docfx pdf` command to build the PDF files. This command creates a `toc.pdf` file for every TOC in the output directory.

PDF can also be configured per TOC directly in `toc.yml` files:

```yaml
pdf: true
items:
- name: Getting Started
  href: getting-started.md
```

For TOCs, the metadata precedence is `fileMetadata` > values in `toc.yml` > `globalMetadata`.
For example, set `pdf: false` in a TOC to exclude it when PDF generation is enabled globally,
unless matching `fileMetadata` explicitly enables it. Likewise, `fileMetadata` can disable PDF
for a TOC that declares `pdf: true`.

Metadata values are selected per key, not deep-merged. Omit a key from the TOC to inherit its
global value when no file metadata matches; an explicit value, including `false` or `null`,
is not treated as an omitted key.

In case the TOC file is auto-generated, use [file metadata](./config.md#metadata) to configure PDF per TOC file:

```json
{
  "build": {
    "fileMetadata": {
      "pdf": {
        "api/**/toc.yml": true
      }
    }
  }
}
```

You can create a single PDF file using a dedicated PDF TOC containing all articles with [Nested TOCs](./table-of-contents.md#nested-tocs) and set `order` to a bigger value to prevent the PDF TOC from appearing on the website.

```yaml
order: 200
items:
- name: Section 1
  href: section-1/toc.yml
- name: Section 2
  href: section-2/toc.yml
```

## PDF Metadata

These metadata applies to TOC files that controls behaviors of PDF generation.

### `pdf`

Indicates whether to generate PDF and shows the "Download PDF" button on the site.

Only `true` generates a PDF: another value, such as `"false"` or `0`, generates none and warns. The other options are read only from a TOC file with `pdf: true`. A TOC file with `pdf: true` that cannot be read, such as one with an option of the wrong type (`pdfTocPage: maybe`), is an error that skips only its own PDF. Warnings about a page name it by its path and its PDF, by the `pdfFileName` and the TOC file, such as `api.pdf (v2/toc.json)`, as several PDFs can print a page.

### `pdfFileName`

Sets the PDF output file name. The default value is `toc.pdf`.

### `pdfTocPage`

Indicates whether to include a "Table of Contents" pages at the beginning.

### `pdfTocSource`

Controls the source for the PDF Table of Contents. Possible values:

- `toc` (default): Generates TOC from the `toc.yml` structure.
- `headings`: Generates TOC from headings (h1, h2, h3, etc.) extracted from document content.

When set to `headings`, the TOC reflects the actual heading structure within each document rather than the navigation defined in `toc.yml`. This is useful for single-document or small documentation sets where you want the PDF TOC to show the internal sections of each document. Only headings the PDF prints are listed: not those of content hidden for another framework, nor of what a PDF of one framework leaves out. The headings of a tab that is not selected are listed with the `modern` template, which prints every tab, and left out with the `default` template, which prints only the selected tab.

```yaml
pdf: true
pdfTocPage: true
pdfTocSource: headings
items:
- name: My Document
  href: my-document.md
```

### `pdfTocHeadingDepth`

Maximum heading level to include in the PDF TOC when `pdfTocSource` is `headings`. Default is `3`, which includes h1, h2, and h3 headings. Set to a higher value (up to 6) to include deeper heading levels.

```yaml
pdfTocSource: headings
pdfTocHeadingDepth: 4  # Include h1-h4 headings
```

### `pdfFramework`

For API documented with several target frameworks ([`targetFrameworks`](../reference/docfx-json-reference.md#targetframeworks)), the framework to print the API pages for, such as `net8.0`. Each page shows the API's content for that framework. APIs and members that do not exist in it are left out of the PDF, as are the classes derived, the interfaces implemented, the members inherited and the extension methods only in other frameworks. The framework stands for the build a project targeting it gets of the part of the docs an API is in, as NuGet picks the nearest framework of a package: that framework, when the part is built for it, else the nearest one it is built for, for each axis value, such as .NET Standard 2.0 for `net10.0` in a part built for .NET Standard 2.0 only; an API that build lacks is left out, such as one only the .NET Standard 2.0 build of a part built for .NET 8 and .NET Standard 2.0 has, in a PDF of `net8.0`. A part is the API of one metadata item, read from the table of contents of the PDF as the [site's picker](../reference/docfx-json-reference.md#_enableapiappliestopicker) reads it from the site's: its frameworks are those of its entries. Without it, the PDF shows every framework, as the site does.

One PDF per framework takes one TOC file each:

```yaml
pdf: true
pdfFileName: api-net462.pdf
pdfFramework: net462
items:
- name: API
  href: api/toc.yml
```

### `pdfAxisValue`

For API documented with an axis ([`axes`](../reference/docfx-json-reference.md#axes)), such as an EF Core version, the id of the value to print the API pages for, such as `ef9`, the same way as `pdfFramework`. APIs without that axis, or with another one, are not affected, except by an id that is also a value of the other axis: pages name values by their ids only, so the API of both is filtered, and the PDF warns. The entries of a page's lists are read by their ids too: an extension method declared in a part of the docs with another axis, whose value has the id of a value of the axis picked from, is left out as that value would be, without a warning, as the site's picker dims it. Give the values of different axes different ids to avoid both. Quote an id that YAML reads as a number or as `true` or `false`, such as `pdfAxisValue: "3.10"`: unquoted, `3.10` is read as the number 3.1, which is used as the id `3.1`, with an `UnquotedTocValue` warning, and `true` or `false` is used as that text, with the same warning. Without `pdfFramework`, each page keeps what differs in the other frameworks of that value, and without `pdfAxisValue`, a PDF of one framework keeps what differs between the values built for it. It can be combined with `pdfFramework`; a combination that leaves out all the API of that value, as EF Core 8 with `netstandard2.0` when EF Core 8 builds for `net8.0` only, warns.

When the value stands for a moniker, with the `moniker` of its [`axes`](../reference/docfx-json-reference.md#axes) value, the PDF leaves out the [moniker sections](versioning.md#write-version-specific-content-with-monikers) of every page that are only for the other monikers of the axis, as picking the value does on the site: a section of the value's moniker, of no moniker of the axis, or without monikers is printed. Without such a value, a PDF prints every moniker section.

The API pages left out are found by the entries of the table of contents that `docfx metadata` writes, so include it, as in `href: api/toc.yml`. An API page from another entry, such as a hand-written one or one with a `uid`, whose API does not exist in the selection is printed without its members, with the rest of its own content, such as its summary, declaration and remarks, and warns. A framework or value that nothing in the table of contents applies to, most likely a typo, or a value an axis declares that no project of it was built for, warns too (a value of none of its axes leaves nothing out, nor does a value leave out a hand-written entry without an axis whose values are of none of the axes that have it), but only when the table of contents carries what its API applies to: through such entries alone, only the pages that are printed without their members warn. An entry whose API does not exist in the selection, but has entries below it that do, such as a namespace whose types exist in fewer frameworks than those of a namespace [`namespaceLayout: nested`](../reference/docfx-json-reference.md#namespacelayout) puts in it, stays in the outline as their heading, without its page. As on the site, a hand-written entry whose `appliesTo` names no framework, and a heading whose remaining entries all lack a name, are left out.

What each page shows for the selection is applied by the `modern` template. With another template, only the table of contents leaves out what the selection lacks; the pages are printed as the site shows them, and the PDF warns once. Like the other `pdf*` options, `pdfFramework` and `pdfAxisValue` are read on the root of a TOC file with `pdf: true` only. A page that fails to apply the selection warns with the error, and is printed as far as it got. Warnings about what a page prints, or about a selection nothing meets, name the PDF by its `pdfFileName` and its table of contents, such as `api.pdf (v2/toc.json)`, or by whichever of the two it has; those about what a table of contents holds name the table of contents. A table of contents with an empty entry where the selection reads frameworks or axis values, such as `appliesTo: [~]`, is an error, and only its PDF is skipped; a key written twice has its last value; `appliesTo: []` says nothing of its entry, which is printed. After a page timed out loading, what the PDF asks it next is given up on after the timeout too ([`DOCFX_PDF_TIMEOUT`](../reference/docfx-environment-variables-reference.md#docfx_pdf_timeout)): a page that does not answer is left out of the PDF with a warning. A page that cannot tell whether it applied the selection, or what it left out, such as one that navigates on its own once loaded, is printed with a warning. A link to a member kept goes to its heading, and one to a member left out, from another page or the page itself, is text; a link into a copy shown in place of an API's content, whose ids end in `_variant1`, or to the value of an enum goes to the top of its page.

### `pdfCoverPage`

A path to an HTML page relative to the root of the output directory. The HTML page will be inserted at the beginning of the PDF file as cover page.

### `pdfPrintBackground`

Indicates whether to include background graphics when rendering the pdf.

### `pdfHeaderTemplate`

HTML template for the print header, or a path to an HTML page relative to the root of the output directory. Should be valid HTML markup with following HTML elements used to inject printing values into them:

- `<span class='pageNumber'></span>`: current page number.
- `<span class='totalPages'></span>`: total pages in the document.

> [!NOTE]
> For text to appear in the header and footer HTML template, you need to explicitly set the `font-size` CSS style.

### `pdfFooterTemplate`

HTML template for the print footer, or a path to an HTML page relative to the root of the output directory. Should use the same format as the [header template](#pdfheadertemplate). Uses the following default footer template if unspecified:

```html
<div style="width: 100%; font-size: 12px;">
  <div style="float: right; padding: 0 2em">
    <span class="pageNumber"></span> / <span class="totalPages"></span>
  </div>
</div>
```

> [!NOTE]
> For the cover page to appear in PDF, it needs to be included in build.
> For instance, if `cover.md` is outputted to `_site/cover.html`, you should set `pdfCoverPage` to `cover.html`.

### `pdfHeaderFooterOnCover`

Indicates whether to include the header and footer on the cover page. Defaults to `false`. Set to `true` to use the configured header and footer templates (or the default footer) on the page specified by `pdfCoverPage`.

### `pdfHeaderFooterOnToc`

Indicates whether to include the header and footer on all table of contents (TOC) pages. Defaults to `false`. Set to `true` to use the configured header and footer templates (or the default footer) on the pages enabled by `pdfTocPage`.

These options are independent and do not add a cover or TOC by themselves. For example, to include headers and footers on both:

```yaml
pdf: true
pdfCoverPage: cover.html
pdfTocPage: true
pdfHeaderFooterOnCover: true
pdfHeaderFooterOnToc: true
items:
- name: Getting Started
  href: getting-started.md
```

Cover and TOC pages count toward `pageNumber` and `totalPages` whether or not their headers and footers are shown.

Headers and footers use each page's size and orientation, so a landscape cover can be combined with portrait TOC and article pages.

## Customize PDF Pages

PDF rendering uses the same HTML site template. To customize PDF page styles, use the [CSS print media](https://developer.mozilla.org/en-US/docs/Web/Guide/Printing):

```css
@media print {
  /* All your print styles go here */
}
```

To preview PDF rendering result, print the HTML page in the web browser, or set _"Emulate CSS media type"_ to *print* in the rendering tab of browser developer tools.

### Customize Cover Page

The site template adds a default margin and removes background graphics for pages in print mode. Use `@page { margin: 0 }` to remove the default margin and use `print-color-adjust: exact` to keep background graphics for cover pages.

See [this example](https://raw.githubusercontent.com/dotnet/docfx/main/samples/seed/pdf/cover.md) on a PDF cover page that fills the whole page with background graphics:

![Alt text](./media/pdf-cover-page.png)

### Customize TOC Page

When `pdfTocPage` is `true`, a Table of Content page is inserted at the beginning of the PDF file.

![Alt text](media/pdf-toc-page.png)

You can customize the PDF page using the following CSS selectors:

- `.pdftoc h1`: The "Table of Contents" heading.
- `.pdftoc ul`: The TOC list.
- `.pdftoc li`: The TOC list item.
- `.pdftoc .page-number`: Page number.
- `.pdftoc .spacer`: The dots between title and page number.
