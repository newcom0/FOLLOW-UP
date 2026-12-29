package com.newcom.presssound

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap

/**
 * The short sounds of a press, with Android's own player for short sounds. A music player for each note (expo-audio) held
 * the app up for a moment every time one was made; here the notes are read beside the app's work, and a press only says
 * which one to play.
 */
class PressSoundModule : Module() {
  private var pool: SoundPool? = null
  private val ready = ConcurrentHashMap.newKeySet<Int>()
  private val asked = HashMap<Int, Promise>()
  private val audio by lazy { appContext.reactContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager }

  override fun definition() = ModuleDefinition {
    Name("PressSound")

    /** Reads a sound file; the answer is its number for `play`, and comes when it can be played. */
    AsyncFunction("load") { path: String, promise: Promise -> load(path, promise) }

    /** Plays it over whatever else is heard. False: it is still being read, or the phone is on silent. */
    Function("play") { note: Int, loud: Float ->
      if (note !in ready || audio?.ringerMode != AudioManager.RINGER_MODE_NORMAL) return@Function false
      return@Function (pool?.play(note, loud, loud, 1, 0, 1f) ?: 0) != 0
    }

    /** Gives all of them back. */
    Function("empty") { empty() }

    OnDestroy { empty() }
  }

  @Synchronized
  private fun notes(): SoundPool = pool ?: SoundPool.Builder()
    .setMaxStreams(4)
    .setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    )
    .build()
    .also { made ->
      made.setOnLoadCompleteListener { _, note, status -> read(made, note, status == 0) }
      pool = made
    }

  @Synchronized
  private fun load(path: String, promise: Promise) {
    val note = notes().load(path, 1)
    if (note == 0) promise.reject(Unreadable()) else asked[note] = promise
  }

  @Synchronized
  private fun read(from: SoundPool, note: Int, good: Boolean) {
    if (pool !== from) return
    if (good) ready.add(note)
    asked.remove(note)?.let { if (good) it.resolve(note) else it.reject(Unreadable()) }
  }

  @Synchronized
  private fun empty() {
    asked.values.forEach { it.reject(Unreadable()) }
    asked.clear()
    ready.clear()
    pool?.release()
    pool = null
  }
}

private class Unreadable : CodedException("This sound can't be read.")
