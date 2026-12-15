/**
 * Client half of session-delete: one Session row menu action that permanently
 * deletes the stored log through the Host half's authenticated route.
 *
 * The action is a structured `ctx.contextMenus` contribution, so it appears in
 * the same menu as the built-in Pin / Rename / Archive rows, after them, and
 * participates in their keyboard navigation. Choosing it only *stages* the
 * deletion: a toast asks for one more explicit confirmation, because removing a
 * Session log cannot be undone. After a successful delete the Host-authoritative
 * Session list is refreshed so the row leaves the sidebar immediately.
 */
window.__ModuleLoader__.load({
  id: '@local/session-delete',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Locale namespace owned by this plugin. */
    const NS = 'session-delete'
    /** Host route registered by this bundle's Host half. */
    const ROUTE = '/api/session-delete/delete'

    /** Trash glyph in the host's 1em stroke-icon proportions. */
    function TrashIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: '1em', height: '1em', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M4 7h16' }),
        h('path', { d: 'M9.5 7V5.2c0-.4.3-.7.7-.7h3.6c.4 0 .7.3.7.7V7' }),
        h('path', { d: 'M6.6 7l.9 11.2c0 .4.4.8.8.8h7.4c.4 0 .8-.4.8-.8L17.4 7' }),
        h('path', { d: 'M10.2 10.6v4.8M13.8 10.6v4.8' }),
      )
    }

    // Dictionaries are flat: the locale service looks a key up verbatim.
    const ZH = {
      'untitled': '未命名会话',
      'menu.delete': '删除会话…',
      'notice.confirm': '将永久删除「{title}」及其全部聊天记录，且无法恢复。',
      'notice.confirmAction': '永久删除',
      'notice.done': '已永久删除「{title}」',
      'notice.failed': '删除失败：{reason}',
      'failure.delete': '删除会话失败，请重试。',
      'reason.invalid-session': '会话标识无效',
      'reason.session-open': '该会话正在打开，请先切换到其他会话',
      'reason.not-stored': '该会话没有存储文件',
      'reason.unsafe-layout': '存储目录结构不符合预期，已中止',
      'reason.delete-failed': '主机删除文件时出错',
    }

    const EN = {
      'untitled': 'Untitled session',
      'menu.delete': 'Delete session…',
      'notice.confirm': '“{title}” and its whole conversation will be deleted permanently. This cannot be undone.',
      'notice.confirmAction': 'Delete permanently',
      'notice.done': 'Deleted “{title}”',
      'notice.failed': 'Delete failed: {reason}',
      'failure.delete': 'Could not delete the session. Try again.',
      'reason.invalid-session': 'the session id is invalid',
      'reason.session-open': 'the session is open — switch to another session first',
      'reason.not-stored': 'the session has no stored log',
      'reason.unsafe-layout': 'the storage layout was not what the plugin expects',
      'reason.delete-failed': 'the host failed while removing files',
    }

    /**
     * Ask the Host half to remove one stored Session.
     * @param sessionId - Session to delete.
     * @returns the Host receipt.
     */
    async function requestDelete(sessionId) {
      const response = await fetch(ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      let payload = null
      try {
        payload = await response.json()
      } catch {
        // A non-JSON body carries no refusal detail; the status stands alone.
      }
      if (!response.ok || payload?.ok !== true) {
        const error = new Error(payload?.message ?? `HTTP ${response.status}`)
        error.code = payload?.code
        throw error
      }
      return payload
    }

    return {
      inject: ['slots', 'contextMenus', 'sessions', 'locale'],
      /**
       * @param ctx - Client plugin context.
       */
      apply(ctx) {
        const t = ctx.locale.bind(NS)

        /** Localized refusal text for one failed delete. */
        const reasonOf = (error) => {
          const code = error?.code
          if (typeof code === 'string') {
            const known = t(`reason.${code}`)
            if (known !== `reason.${code}`) return known
          }
          return error instanceof Error ? error.message : String(error)
        }

        /** Stage one permanent deletion behind an explicit confirmation. */
        const stageDelete = (target) => {
          const title = target.displayTitle?.trim() ? target.displayTitle : t('untitled')
          ctx.contextMenus.notify(t('notice.confirm', { title }), false, {
            label: t('notice.confirmAction'),
            failureLabel: t('failure.delete'),
            run: async () => {
              try {
                await requestDelete(target.sessionId)
              } catch (error) {
                ctx.contextMenus.notify(t('notice.failed', { reason: reasonOf(error) }), false)
                return
              }
              ctx.contextMenus.notify(t('notice.done', { title }), true)
              try {
                // Best effort: the row also leaves on the next list pull.
                await ctx.sessions.refresh()
              } catch {
                // A failed refresh is not a failed deletion.
              }
            },
          })
        }

        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'session-delete: dictionaries')

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: 'session-delete.trash',
        }, TrashIcon))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session.delete-forever',
          target: 'session',
          order: 700,
          resolve: target => [{
            id: 'delete',
            label: t('menu.delete'),
            icon: { key: 'session-delete.trash' },
            danger: true,
            separatorBefore: true,
            afterContent: true,
            run: () => { stageDelete(target) },
          }],
        }), 'session-delete: session menu action')
      },
    }
  },
})
