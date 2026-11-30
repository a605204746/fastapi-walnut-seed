/**
 * 图形验证码生成（@napi-rs/canvas 实现，输出 PNG，对齐 Python Pillow 画法）。
 *
 * - math 模式：生成形如 `3+5=?` 的算式，返回 (算式, 答案)；
 * - char 模式：生成 4 位字母数字随机串，返回 (随机串, 随机串)。
 * 图片为 160x60 PNG（base64 不带 data URI 前缀，前端自行拼接 data:image/png;base64,）。
 */

import { createCanvas } from '@napi-rs/canvas'
import { randomInt } from 'node:crypto'

const WIDTH = 160
const HEIGHT = 60
const TEXT_COLORS = ['#195ab4', '#b42828', '#1e8c3c', '#783caa', '#c86e14']

function randomColor(): string {
  return TEXT_COLORS[randomInt(0, TEXT_COLORS.length - 1)]!
}

function randomBgColor(): string {
  const r = randomInt(230, 251)
  const g = randomInt(230, 251)
  const b = randomInt(230, 251)
  return `rgb(${r},${g},${b})`
}

/** 渲染文本为 PNG base64（不带 data URI 前缀）。 */
function renderPng(text: string): string {
  const canvas = createCanvas(WIDTH, HEIGHT)
  const ctx = canvas.getContext('2d')

  // 背景
  ctx.fillStyle = randomBgColor()
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // 干扰线
  ctx.lineWidth = 1
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = randomColor()
    ctx.beginPath()
    ctx.moveTo(randomInt(0, WIDTH + 1), randomInt(0, HEIGHT + 1))
    ctx.lineTo(randomInt(0, WIDTH + 1), randomInt(0, HEIGHT + 1))
    ctx.stroke()
  }

  // 干扰圈
  for (let i = 0; i < 3; i++) {
    const x = randomInt(0, WIDTH - 20 + 1)
    const y = randomInt(0, HEIGHT - 20 + 1)
    const r = randomInt(5, 13)
    ctx.strokeStyle = randomColor()
    ctx.beginPath()
    ctx.ellipse(x + r, y + r, r, r, 0, 0, Math.PI * 2)
    ctx.stroke()
  }

  // 文本（top 锚定，对齐 Pillow draw.text）
  ctx.font = 'bold 40px sans-serif'
  ctx.textBaseline = 'top'
  let offset = 12
  const step = (WIDTH - 24) / Math.max(text.length, 1)
  for (const ch of text) {
    ctx.fillStyle = randomColor()
    ctx.fillText(ch, offset, randomInt(2, 13))
    offset += step
  }

  return canvas.toBuffer('image/png').toString('base64')
}

/**
 * 数学算式验证码。
 * 返回 [展示文本如 `3+5=?`, 答案, base64 PNG]。
 */
export function generateMath(numberLength = 1): [string, string, string] {
  const bound = 10 ** Math.max(numberLength, 1)
  const a = randomInt(0, bound)
  const b = randomInt(0, bound)
  let text: string
  let answer: string
  if (randomInt(0, 2) === 0) {
    text = `${a}+${b}=?`
    answer = String(a + b)
  } else {
    const [x, y] = a >= b ? [a, b] : [b, a]
    text = `${x}-${y}=?`
    answer = String(x - y)
  }
  return [text, answer, renderPng(text)]
}

/**
 * 字符验证码。
 * 返回 [随机串, 随机串, base64 PNG]。
 */
export function generateChar(charLength = 4): [string, string, string] {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let code = ''
  for (let i = 0; i < Math.max(charLength, 1); i++) {
    code += chars[randomInt(0, chars.length)]
  }
  return [code, code, renderPng(code)]
}
