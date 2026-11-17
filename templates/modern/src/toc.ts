// Licensed to the .NET Foundation under one or more agreements.
// The .NET Foundation licenses this file to you under the MIT license.

import { TemplateResult, html, render } from 'lit-html'
import { classMap } from 'lit-html/directives/class-map.js'
import { breakWordLit, meta, isExternalHref, loc, isSameURL, isRtl } from './helper'
import { Selection, Toc, TocEntry, entryDisplay, entrySelection, fetchToc, getChoices, getSelection, isPickerEnabled, onSelectionChange, shownEntries, isEntryShown, AppliesToGroup, Axis, isAvailable, unitsOf } from './appliesTo'

export type TocNode = TocEntry & {
  expanded?: boolean
  items?: TocNode[]
}

/**
 * @returns active TOC nodes
 */
export async function renderToc(): Promise<TocNode[]> {
  const tocrel = meta('docfx:tocrel')
  if (!tocrel) {
    return []
  }

  const disableTocFilter = meta('docfx:disabletocfilter') === 'true'

  const tocUrl = new URL(tocrel.replace(/.html$/gi, '.json'), window.location.href)
  const toc = await fetchToc(tocUrl) as Toc & { items: TocNode[], pdf?: boolean, pdfFileName?: string }
  const { items, pdf, pdfFileName } = toc
  const picker = isPickerEnabled()

  const tocFilterUrl = disableTocFilter ? '' : (localStorage?.getItem('tocFilterUrl') || '')
  let tocFilter = disableTocFilter ? '' : (localStorage?.getItem('tocFilter') || '')

  if (tocFilterUrl === '' || tocFilterUrl !== tocUrl.toString()) {
    tocFilter = ''
    if (!disableTocFilter) {
      localStorage?.setItem('tocFilter', '')
      localStorage?.setItem('tocFilterUrl', tocUrl.toString())
    }
  }

  const activeNodes = []
  const selectedNodes = []
  items.forEach(initTocNodes)

  const tocContainer = document.getElementById('toc')
  if (tocContainer) {
    renderToc()
    if (picker) {
      onSelectionChange(renderToc)
    }

    const activeElements = tocContainer.querySelectorAll('li.active')
    const lastActiveElement = activeElements[activeElements.length - 1]
    if (lastActiveElement) {
      lastActiveElement.scrollIntoView({ block: 'nearest' })
      /* eslint-disable no-self-assign */
      if (location.hash) {
        location.href = location.href
      }
    }
  }

  if (selectedNodes.length > 0) {
    const keep = picker ? (node: TocEntry) => activeNodes.includes(node) : () => true
    const renderNext = () => renderNextArticle(shownEntries(items, selection(), frameworks(), keep), selectedNodes[0])
    renderNext()
    if (picker) {
      onSelectionChange(renderNext)
    }
  }

  return activeNodes.slice(0, -1)

  function frameworks(): string[] {
    return getChoices(toc, activeNodes).frameworks
  }

  // the selection at the root; an entry with an axis of its own has the value picked for that axis below it
  function selection(): Selection {
    return picker ? getSelection(toc.axis, frameworks()) : {}
  }

  function initTocNodes(node: TocNode): boolean {
    let active
    if (node.href) {
      const url = new URL(node.href, tocUrl)
      node.href = url.href
      active = isExternalHref(url) ? false : isSameURL(url, window.location)
      if (active) {
        if (node.items) {
          node.expanded = true
        }
        selectedNodes.push(node)
      }
    }

    if (node.items) {
      for (const child of node.items) {
        if (initTocNodes(child)) {
          active = true
          node.expanded = true
        }
      }
    }

    if (active) {
      activeNodes.unshift(node)
      return true
    }
    return false
  }

  function renderToc() {
    render(html`
      ${renderTocFilter()}
      <div class="flex-fill overflow-y-auto">${renderTocNodes(items, selection()) || renderNoFilterResult()}</div>
      ${renderDownloadPdf()}`, tocContainer)
  }

  function renderTocNodes(nodes: TocNode[], selection: Selection): TemplateResult {
    const result = nodes.map(node => {
      const { href, name, items, expanded } = node
      if (!name) {
        return null
      }

      // APIs that do not exist in what the reader picked are left out, and groups of them only, except the page being
      // read and its parents
      const own = picker ? entrySelection(node, selection, frameworks()) : selection
      const display = picker ? entryDisplay(node, selection, frameworks(), n => activeNodes.includes(n)) : (items?.length > 0 ? 'group' : 'leaf')
      if (display === 'none') {
        return null
      }

      const isLeaf = display === 'leaf'

      const children = isLeaf ? null : renderTocNodes(items, own)
      if (tocFilter !== '' && !children && !name.toLowerCase().includes(tocFilter.toLowerCase())) {
        return null
      }

      // the heading of entries that exist in the selection, when the entry itself does not, has no link to its page
      const dom = href && display !== 'heading'
        ? html`<a class='${classMap({ 'nav-link': !activeNodes.includes(node) })}' href=${href}>${breakWordLit(name)}</a>`
        : (isLeaf
            ? html`<span class='text-body-tertiary name-only'>${breakWordLit(name)}</a>`
            : html`<a class='${classMap({ 'nav-link': !activeNodes.includes(node) })}' href='#' @click=${toggleExpand}>${breakWordLit(name)}</a>`)

      const isExpanded = (tocFilter !== '' && expanded !== false && children != null) || expanded === true

      return html`
        <li class=${classMap({ expander: !isLeaf, expanded: isExpanded, active: activeNodes.includes(node) })}>
          ${isLeaf ? null : html`<span class='expand-stub' @click=${toggleExpand}></span>`}
          ${dom}
          ${children}
        </li>`

      function toggleExpand(e) {
        e.preventDefault()
        node.expanded = !isExpanded
        renderToc()
      }
    }).filter(node => node)

    return result.length > 0 ? html`<ul>${result}</ul>` : null
  }

  function renderTocFilter(): TemplateResult {
    return disableTocFilter
      ? null
      : html`
      <form class='filter'>
        <i class='bi bi-filter'></i>
        <input class='form-control' @input=${filterToc} value='${tocFilter}' type='search' placeholder='${loc('tocFilter')}' autocomplete='off' aria-label='${loc('tocFilter')}'>
      </form>`

    function filterToc(e: Event) {
      tocFilter = (<HTMLInputElement>e.target).value.trim()
      localStorage?.setItem('tocFilter', tocFilter)
      renderToc()
    }
  }

  function renderNoFilterResult(): TemplateResult {
    return tocFilter === '' ? null : html`<div class='no-result'>${loc('searchNoResults', { query: tocFilter })}</div>`
  }

  function renderDownloadPdf(): TemplateResult {
    return pdf ? html`<div class="py-2 mb-md-4"><a class="pdf-link" href="${new URL(pdfFileName || 'toc.pdf', tocUrl)}">${loc('downloadPdf')}</a></div>` : null
  }
}

/** Links the articles before and after `node` among the entries with a link that the table of contents shows. */
function renderNextArticle(tocNodes: TocEntry[], node: TocEntry) {
  const nextArticle = document.getElementById('nextArticle')
  if (!nextArticle) {
    return
  }

  const i = tocNodes.findIndex(n => n === node)
  const prev = tocNodes[i - 1]
  const next = tocNodes[i + 1]

  // The chevrons point to where the articles are: right-to-left pages read from right to left
  const prevIcon = isRtl() ? 'right' : 'left'
  const nextIcon = isRtl() ? 'left' : 'right'
  const prevButton = prev ? html`<div class="prev"><span><i class='bi bi-chevron-${prevIcon}'></i> ${loc('prevArticle')}</span> <a href="${prev.href}" rel="prev">${breakWordLit(prev.name)}</a></div>` : null
  const nextButton = next ? html`<div class="next"><span>${loc('nextArticle')} <i class='bi bi-chevron-${nextIcon}'></i></span> <a href="${next.href}" rel="next">${breakWordLit(next.name)}</a></div>` : null

  render(prev || next ? html`${prevButton} ${nextButton}` : html``, nextArticle)
}
