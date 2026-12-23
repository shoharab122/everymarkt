// Makes your app's upload key ONCE and helps you put it in GitHub.   node playstore/make-key.mjs
// The key stays on this Mac in the folder "Everymarkt-Play-Key" (outside the project, so it is never pushed).
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'

const dir = join(process.env.EM_KEY_DIR || homedir(), 'Everymarkt-Play-Key'), p12 = join(dir, 'upload.p12'), pwf = join(dir, 'password.txt')
if (!existsSync(p12)) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const pw = randomBytes(24).toString('hex'), k = join(dir, 'k.tmp'), c = join(dir, 'c.tmp'), env = { ...process.env, EMPW: pw }
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:4096', '-sha256', '-days', '12000', '-nodes', '-keyout', k, '-out', c, '-subj', '/CN=Everymarkt/O=Everymarkt/C=BD'], { stdio: 'pipe' })
    execFileSync('openssl', ['pkcs12', '-export', '-inkey', k, '-in', c, '-out', p12, '-name', 'upload', '-passout', 'env:EMPW'], { env, stdio: 'pipe' })
    writeFileSync(pwf, pw + '\n'); chmodSync(p12, 0o600); chmodSync(pwf, 0o600)
  } catch (e) { rmSync(p12, { force: true }); console.error('Could not make the key: ' + (e.stderr || e.message)); process.exit(1) } finally { rmSync(k, { force: true }); rmSync(c, { force: true }) }
  console.log('\n✓ Key made: ' + dir)
} else console.log('\n✓ You already have a key, using it again: ' + dir)
console.log('  Keep a copy of this folder in a safe place. Never send it to anyone and never put it in the project.\n')

const copy = t => spawnSync('pbcopy', { input: t }).status === 0
const rl = createInterface({ input: process.stdin, output: process.stdout })
let remote = ''; try { remote = execFileSync('git', ['remote', 'get-url', 'origin'], { stdio: 'pipe' }).toString().trim().replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '').replace(/\/\/[^@/]*@/, '//') } catch { /* no git */ }
const page = (remote || 'https://github.com/shoharab122/everymarkt') + '/settings/secrets/actions/new'
const steps = [['ANDROID_KEY', readFileSync(p12).toString('base64')], ['ANDROID_KEY_PASSWORD', readFileSync(pwf, 'utf8').trim()]]
for (const [i, [name, value]] of steps.entries()) {
  const ok = copy(value)
  if (ok) spawnSync('open', [page])
  console.log(`${i + 1}. On the GitHub page that opened (${page}):\n   Name:    ${name}\n   Secret:  ${ok ? 'press Cmd + V (it is copied already)' : 'could not copy it; it is in the folder above'}\n   Then click "Add secret".`)
  await rl.question('   Done? Press Enter here. ')
  console.log('')
}
copy(''); rl.close()
console.log('✓ Finished. Now build the app: GitHub > Actions > Build Android app > Run workflow.\n')
