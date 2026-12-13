import { seasons } from './world'
import { deleteCopy, listCopies, paintMap, readCopy, type SavedIsland } from './library'

interface Actions {
  saveCopy(): Promise<void>
  openCopy(record: string): boolean
}

export function setupLibrary(actions: Actions, notify: (message: string) => void, resetTools: () => void) {
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T
  const save = get('save')
  const saved = get('saved')
  const library = get<HTMLDialogElement>('library')
  const status = get<HTMLElement>('library-status')
  const list = get<HTMLUListElement>('saved-list')
  const template = get<HTMLTemplateElement>('copy-template')
  const dialog = get<HTMLDialogElement>('copy-dialog')
  const confirm = get('copy-confirm')
  const cancel = get('copy-cancel')
  const error = get<HTMLElement>('copy-error')
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

  save.onclick = async () => {
    save.disabled = saved.disabled = true
    try {
      await actions.saveCopy()
    } catch {
      notify('Could not save a copy. Check browser storage and try again.')
    } finally {
      save.disabled = saved.disabled = false
    }
  }

  function row(card: SavedIsland) {
    const item = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement
    const open = item.querySelector<HTMLButtonElement>('.open-copy')!
    const remove = item.querySelector<HTMLButtonElement>('.delete-copy')!
    const title = 'Island ' + card.seed + ' · Copy ' + card.id
    const when = date.format(card.time)
    item.querySelector('b')!.textContent = title
    item.querySelector('small')!.textContent = card.season + ' · ' + when
    const canvas = item.querySelector('canvas')!
    if (card.map instanceof ImageData && card.map.width === 152 && card.map.height === 104)
      paintMap(canvas, card.map)
    else canvas.hidden = true
    open.setAttribute('aria-label', 'Open ' + title + ', ' + card.season + ', ' + when)
    remove.setAttribute('aria-label', 'Delete ' + title + ', ' + when)
    remove.title = 'Delete saved copy'
    open.onclick = () => choose(card, false)
    remove.onclick = () => choose(card, true)
    return item
  }

  let request = 0
  async function render() {
    const token = ++request
    list.replaceChildren()
    status.textContent = 'Loading saved islands…'
    try {
      const cards = await listCopies()
      if (token !== request || !library.open) return
      const valid = cards.filter(
        (card) =>
          card &&
          Number.isSafeInteger(card.id) &&
          card.id > 0 &&
          Number.isInteger(card.seed) &&
          card.seed >= 1 &&
          card.seed <= 999999 &&
          seasons.includes(card.season) &&
          Number.isSafeInteger(card.time) &&
          Math.abs(card.time) <= 8.64e15,
      )
      list.replaceChildren(...valid.reverse().map(row))
      status.textContent =
        valid.length !== cards.length
          ? 'Some saved islands could not be read.'
          : cards.length
            ? ''
            : 'No saved islands yet.'
    } catch {
      if (token === request) status.textContent = 'Could not load your islands. Check browser storage.'
    }
  }

  saved.onclick = () => {
    library.showModal()
    void render()
  }
  get('library-close').onclick = () => library.close()
  cancel.onclick = () => dialog.close()
  dialog.oncancel = (event) => {
    if (confirm.disabled) event.preventDefault()
  }

  function choose(card: SavedIsland, deleting: boolean) {
    get<HTMLElement>('copy-title').textContent =
      (deleting ? 'Delete' : 'Open') + ' copy ' + card.id + ' of island ' + card.seed + '?'
    get<HTMLElement>('copy-note').textContent = deleting
      ? 'This permanently deletes the copy from ' +
        date.format(card.time) +
        '. Your active island stays as it is.'
      : 'This replaces your current autosave. Save a copy first to keep your current island.'
    error.textContent = ''
    confirm.textContent = deleting ? 'Delete copy' : 'Open island'
    confirm.classList.toggle('danger', deleting)
    dialog.showModal()
    confirm.onclick = async () => {
      confirm.disabled = cancel.disabled = true
      try {
        if (deleting) {
          await deleteCopy(card.id)
          dialog.close()
          get('library-close').focus()
          await render()
          return
        }
        const record = await readCopy(card.id)
        if (!record) {
          error.textContent = 'This copy is no longer available. Reopen the folder to refresh.'
          return
        }
        if (!actions.openCopy(record)) {
          error.textContent = 'Another tab changed your island. Reload this tab before opening a copy.'
          return
        }
        dialog.close()
        library.close()
        resetTools()
        notify('Opened island ' + card.seed)
      } catch {
        error.textContent = deleting
          ? 'Could not delete the saved copy.'
          : 'Could not open this copy. Check the save and available storage.'
      } finally {
        confirm.disabled = cancel.disabled = false
      }
    }
  }
}
