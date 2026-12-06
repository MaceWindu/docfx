// Licensed to the .NET Foundation under one or more agreements.
// The .NET Foundation licenses this file to you under the MIT license.

import AnchorJs from 'anchor-js'
import { render, html, TemplateResult } from 'lit-html'
import { until } from 'lit-html/directives/until.js'
import { breakWordLit, meta, isExternalHref, loc, options, isCursiveScript } from './helper'
import { localeSelector, monikerSelector, pageMonikerNames, versionSelector } from './selector'
import { themePicker } from './theme'
import { Toc, TocEntry, addHeadingAnchors, appliesToPicker, appliesToPickerShown, isHiddenBySelection, isNavEntryShown, loadChoices, onSelectionChange, standsForMonikers } from './appliesTo'
import { TocNode } from './toc'

export type NavItem = {
  name: string
  href: URL
}

export type NavItemContainer = {
  name: string
  items: NavItem[]
}

/**
 * @returns active navbar items
 */
export async function renderNavbar(): Promise<NavItem[]> {
  const navbar = document.getElementById('navbar')
  if (!navbar) {
    return []
  }

  const { iconLinks } = await options()
  // the entries of the navbar's table of contents, which say what each item applies to
  const entries = new WeakMap<NavItem | NavItemContainer, TocEntry>()
  let navToc: Toc = { items: [] }
  const navItems = await loadNavItems()
  const activeItem = findActiveItem(navItems)

  // The picker needs the table of contents: the navbar does not wait for it, and shows the picker once it is there.
  let choices: Awaited<ReturnType<typeof loadChoices>> = { frameworks: [] }
  loadChoices().then(loaded => {
    choices = loaded
    return loaded.frameworks.length > 0 ? renderCore() : undefined
  }).catch(console.error)

  const menuItem = item => {
    const current = (item === activeItem ? 'page' : false)
    const active = (item === activeItem ? 'active' : null)
    return html`<li class='nav-item'><a class='nav-link ${active}' aria-current=${current} href=${item.href}>${breakWordLit(item.name)}</a></li>`
  }

  // What the selection leaves out goes, as in the table of contents, where the navbar's is that of an API.
  const shown = <T extends NavItem | NavItemContainer>(items: T[], parent?: NavItemContainer) =>
    items.filter(item => isNavEntryShown(navToc, entries.get(item), parent && entries.get(parent), item === activeItem || ('items' in item && item.items.includes(activeItem))))

  const menu = () => html`
    <ul class='navbar-nav'>${shown(navItems).map(item => {
    if ('items' in item) {
      const active = item.items.some(i => i === activeItem) ? 'active' : null
      return html`
            <li class='nav-item dropdown'>
              <a class='nav-link dropdown-toggle ${active}' href='#' role='button' data-bs-toggle='dropdown' aria-expanded='false'>
                ${breakWordLit(item.name)}
              </a>
              <ul class='dropdown-menu'>${shown(item.items, item).map(menuItem)}</ul>
            </li>`
    } else {
      return menuItem(item)
    }
  })
    }</ul>`

  // The selectors fetch their entries over the network, render the navbar
  // without blocking and fill the selectors in when they are ready
  const version = versionSelector().catch(() => '')
  const locale = localeSelector().catch(() => '')
  const moniker = monikerSelector().catch(() => '')

  // Where the values of the picker's axes stand for every moniker of the page, the picker shows the sections of the
  // value picked, and the moniker selector would be a second dropdown for the same choice.
  const monikersPicked = () => appliesToPickerShown(choices) &&
    standsForMonikers([choices.axis, ...(choices.axes || [])].filter(a => a), pageMonikerNames())

  async function renderCore() {
    const icons = html`
      <form class="icons">
        ${iconLinks?.map(i => html`<a href="${i.href}" title="${i.title}" class="btn border-0"><i class="bi bi-${i.icon}"></i></a>`)}
        ${appliesToPicker(choices)}
        ${until(version, '')}
        ${until(locale, '')}
        ${monikersPicked() ? '' : until(moniker, '')}
        ${await themePicker(renderCore)}
      </form>`

    render(html`${menu()} ${icons}`, navbar)
  }

  await renderCore()
  onSelectionChange(renderCore)

  return activeItem ? [activeItem] : []

  async function loadNavItems(): Promise<(NavItem | NavItemContainer)[]> {
    const navrel = meta('docfx:navrel')
    if (!navrel) {
      return []
    }

    const navUrl = new URL(navrel.replace(/.html$/gi, '.json'), window.location.href)
    navToc = await fetch(navUrl).then(res => res.json())
    const keep = <T extends NavItem | NavItemContainer>(item: T, entry: TocEntry): T => {
      entries.set(item, entry)
      return item
    }
    return navToc.items.map((a: TocEntry) => {
      if ('items' in a) {
        return keep({ name: a.name, items: a.items.map(i => keep({ name: i.name, href: new URL(i.href, navUrl) }, i)) }, a)
      }
      return keep({ name: a.name, href: new URL(a.href, navUrl) }, a)
    })
  }
}

export function renderBreadcrumb(breadcrumb: (NavItem | TocNode)[]) {
  const container = document.getElementById('breadcrumb')
  if (container) {
    render(
      html`
        <ol class="breadcrumb">
          ${breadcrumb.map(i => html`<li class="breadcrumb-item"><a href="${i.href}">${breakWordLit(i.name)}</a></li>`)}
        </ol>`,
      container)
  }
}

export async function renderInThisArticle() {
  await renderAnchors()
  renderOutline()
}

/**
 * Re-renders the outline, e.g. after moniker sections have been hidden, or another framework picked, so that
 * it reflects the content that is visible.
 */
export function renderOutline() {
  const affix = document.getElementById('affix')
  if (affix) {
    render(inThisArticle(), affix)
  }
}

async function renderAnchors() {
  const anchors = new AnchorJs()
  const { anchors: anchorsOptions } = await options()
  anchors.options = Object.assign({
    visible: 'hover',
    icon: '#',
    ariaLabel: loc('anchor')
  }, anchorsOptions)

  addHeadingAnchors(headings => anchors.add(headings))

  /* eslint-disable no-self-assign */
  if (location.hash) {
    location.href = location.href
  }
}

function inThisArticle(): TemplateResult {
  const headings = Array.from(document.querySelectorAll<HTMLHeadingElement>('article h2, article h3'))
    // the content of an API for other frameworks is hidden until picked, and has headings of its own; a tab not picked
    // is listed, as it is without the picker
    .filter(h => !isHiddenBySelection(h))
    // Headings inside moniker sections that are hidden don't lead to visible content
    .filter(h => h.closest<HTMLElement>('div[data-moniker]')?.style.display !== 'none')

  if (headings.length > 0) {
    const title = loc('inThisArticle')
    return html`
      <h5 class="border-bottom${isCursiveScript(title) ? '' : ' letter-spacing'}">${title}</h5>
      <ul>${headings.map(h => h.tagName === 'H2'
        ? html`<li><a class="link-body-emphasis" href="#${h.id}">${breakWordLit(headingTitle(h))}</a></li>`
        : html`<li><a class="link-secondary" href="#${h.id}">${breakWordLit(headingTitle(h))}</a></li>`
    )}</ul>`
  }
}

// The frameworks a member applies to are shown in its heading, but are not part of its name.
function headingTitle(heading: HTMLHeadingElement): string {
  const title = heading.cloneNode(true) as HTMLHeadingElement
  title.querySelectorAll('.applies-to, .applies-to-unavailable-badge').forEach(e => e.remove())
  return title.textContent
}

function findActiveItem(items: (NavItem | NavItemContainer)[]): NavItem {
  const url = new URL(window.location.href)
  let activeItem: NavItem
  let maxPrefix = 0
  for (const item of items.map(i => 'items' in i ? i.items : i).flat()) {
    if (isExternalHref(item.href)) {
      continue
    }
    const prefix = commonUrlPrefix(url, item.href)
    if (prefix === maxPrefix) {
      activeItem = undefined
    } else if (prefix > maxPrefix) {
      maxPrefix = prefix
      activeItem = item
    }
  }
  return activeItem
}

function commonUrlPrefix(url: URL, base: URL): number {
  const urlSegments = url.pathname.split('/')
  const baseSegments = base.pathname.split('/')
  let i = 0
  while (i < urlSegments.length && i < baseSegments.length && urlSegments[i] === baseSegments[i]) {
    i++
  }
  return i
}
