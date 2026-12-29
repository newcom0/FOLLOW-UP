/**
 * Closes the windows open over the page, the top one first, each as Escape would, so what is opened next is not behind
 * them. False: one of them stays, because it asks about something that is not saved; the person answers it first.
 */
export async function leaveWindows(): Promise<boolean> {
  for (;;) {
    const top = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].at(-1);
    if (!top) return true;
    // Ours say no to the browser and close themselves (dialog.tsx); one that says nothing is closed here.
    if (top.dispatchEvent(new Event("cancel", { cancelable: true }))) top.close();
    await new Promise((done) => setTimeout(done, 30));
    if (top.isConnected && top.open) return false;
  }
}
