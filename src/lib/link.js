// A real link that opens inside the store. A normal tap does what a button would do. But the customer can also open it in a new tab
// or copy it, and Google can follow it.   <a className="card" {...link('/women', () => go('category', …))}>
export const plainTap = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button)
export const link = (href, f) => (href ? { href, draggable: false, onClick: e => { if (plainTap(e)) { e.preventDefault(); f(e) } } } : { type: 'button', onClick: f })
