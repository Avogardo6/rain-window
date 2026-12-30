import AppKit
import WebKit

// Only linked into a separate test executable using a nonpersistent data store.
@MainActor
func verify(_ page: WKWebView) {
    let check = """
    const ensure = (value, what) => { if (!value) throw Error(what) }
    ensure(window.tick && saved && $('time').textContent === '25:00', 'clock')
    ensure(views.length === 11 && sceneButtons.length === 11, 'scenes')
    ensure($('now').textContent.includes(':'), 'local time')
    prefs.linked = false
    state.config.bell = false
    $('start').click()
    ensure(state.end > Date.now(), 'start')
    state.end = Date.now()-100
    tick();tick()
    ensure(state.mode === 1 && state.log[dayOf(Date.now()-100)].count === 1, 'completion')
    $('plans').click()
    $('planInput').value = 'WebKit test'
    $('planInput').oninput()
    $('addPlan').click()
    document.querySelector('#planList input').click()
    ensure(JSON.parse(localStorage.getItem('rainwindow.plans.1'))[0].done, 'plan storage')
    closePanel()
    prefs.travel = false
    const decoder = new OfflineAudioContext(2, 1, 44100)
    let tracks = 0
    for (const [i, v] of views.entries()) {
      sceneButtons[i].click()
      ensure(prefs.scene === i && $('track').textContent === v.name, 'scene switch')
      for (const [key, range] of [[v.base,v.baseRange],[v.audio,v.range]]) {
        const bytes = Uint8Array.from(atob(recordings[key]), c => c.charCodeAt(0))
        const buf = await decoder.decodeAudioData(bytes.buffer)
        ensure(buf.numberOfChannels === 2 && buf.duration >= range[1], key)
        tracks++
      }
    }
    return 'WebKit OK: plan storage, timer completion, '+views.length+' scenes, '+tracks+' stereo tracks'
    """
    Task {
        do {
            let result = try await page.callAsyncJavaScript(check, arguments: [:], in: nil, contentWorld: .page)
            print(result ?? "no result")
            guard let message = result as? String, message.contains("22 stereo tracks") else { exit(1) }
            exit(0)
        } catch {
            print((error as NSError).userInfo)
            exit(1)
        }
    }
}
