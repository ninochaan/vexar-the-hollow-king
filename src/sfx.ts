import { engine, AudioSource } from '@dcl/sdk/ecs'
import type { Entity } from '@dcl/sdk/ecs'

// Tiny ffmpeg-generated MP3 clips live in sounds/ and ship with the scene.
// One entity per clip; replay = rewind currentTime and set playing = true.

const clips = new Map<string, Entity>()

function makeClip(name: string, url: string, loop: boolean, volume: number) {
  const entity = engine.addEntity()
  AudioSource.create(entity, {
    audioClipUrl: url,
    loop,
    playing: false,
    volume,
    global: true
  })
  clips.set(name, entity)
}

export function initSfx() {
  makeClip('shoot', 'sounds/shoot.mp3', false, 0.7)
  makeClip('hit', 'sounds/hit.mp3', false, 0.9)
  makeClip('core', 'sounds/core.mp3', false, 0.9)
  makeClip('slam', 'sounds/slam.mp3', false, 1.0)
  makeClip('roar', 'sounds/roar.mp3', false, 0.9)
  makeClip('victory', 'sounds/victory.mp3', false, 1.0)
  makeClip('defeat', 'sounds/defeat.mp3', false, 1.0)
  makeClip('ambient', 'sounds/ambient.mp3', true, 0.25)
}

export function playSfx(name: string) {
  const entity = clips.get(name)
  if (entity === undefined) return
  const audio = AudioSource.getMutableOrNull(entity)
  if (!audio) return
  audio.currentTime = 0
  audio.playing = true
}

export function stopSfx(name: string) {
  const entity = clips.get(name)
  if (entity === undefined) return
  const audio = AudioSource.getMutableOrNull(entity)
  if (audio) audio.playing = false
}
