package com.newcom.fieldtouch

import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs

/**
 * A finger that starts on a text field and goes up or down moves the page. Android asks a field whether it can scroll
 * itself, and one line of Arabic always says yes (its words begin at the right), so the page stood still.
 */
class FieldTouchModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FieldTouch")

    /** For the field with this number, as soon as it is on the screen. */
    AsyncFunction("letPageScroll") { tag: Int -> find(tag, 6) }.runOnQueue(Queues.MAIN)
  }

  private fun find(tag: Int, tries: Int) {
    val field = appContext.findView<View>(tag)
    if (field != null) field.setOnTouchListener(UpAndDown())
    else if (tries > 0) Handler(Looper.getMainLooper()).postDelayed({ find(tag, tries - 1) }, 120)
  }
}

private class UpAndDown : View.OnTouchListener {
  private var x = 0f
  private var y = 0f

  override fun onTouch(field: View, e: MotionEvent): Boolean {
    if (e.actionMasked == MotionEvent.ACTION_DOWN) {
      x = e.rawX
      y = e.rawY
    } else if (
      e.actionMasked == MotionEvent.ACTION_MOVE &&
      abs(e.rawY - y) > abs(e.rawX - x) &&
      !field.canScrollVertically(-1) &&
      !field.canScrollVertically(1)
    ) {
      field.parent?.requestDisallowInterceptTouchEvent(false)
    }
    return false
  }
}
