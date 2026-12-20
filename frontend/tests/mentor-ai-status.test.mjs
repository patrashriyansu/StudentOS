import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { URL } from 'node:url'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('mentor request and message routes render their own controls', async () => {
  const pages = await read('../src/pages/RoleWorkspaces.tsx')
  const mentor = pages.slice(pages.indexOf('export function MentorWorkspace()'), pages.indexOf('export function FacultyWorkspace()'))
  assert.match(mentor, /requests:'Mentor requests',messages:'Private messages'/)
  assert.match(mentor, /path==='requests'&&/)
  assert.match(mentor, /api\.patch\('\/workspaces\/mentor\/requests\//)
  assert.match(mentor, /path==='messages'&&/)
  assert.match(mentor, /api\.get\('\/workspaces\/mentor\/messages\//)
  assert.match(mentor, /\/workspaces\/mentor\/messages\/'\+selectedStudentId/)
  assert.match(mentor, /students\.map\(s=>\(\{value:String\(s\.student_id\)/)
})

test('chatbot status uses model availability and displays setup guidance', async () => {
  const page = await read('../src/pages/AIAssistant.tsx')
  assert.match(page, /setAiAvailable\(Boolean\(data\.available\)\)/)
  assert.match(page, /setAiSetupMessage\(data\.message/)
  assert.match(page, /\{aiSetupMessage\}/)
  assert.doesNotMatch(page, /AI provider connected/)
})
