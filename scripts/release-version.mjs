// Release gate: a version tag must match the product version in every file that
// declares one. Run it from the repository root with TAG set or as the first
// argument. It prints the version on stdout and exits non-zero on a mismatch.
import {readFileSync} from 'node:fs'

const tag = process.env.TAG ?? process.argv[2] ?? ''
if (!/^v\d+\.\d+\.\d+([-+][0-9A-Za-z.-]+)?$/.test(tag)) {
  console.error(`The tag must look like vX.Y.Z, got "${tag}".`)
  process.exit(1)
}
const version = tag.slice(1)
const problems = []

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
if (pkg.version !== version) problems.push(`package.json has version ${pkg.version}`)

const gradle = readFileSync('android/app/build.gradle.kts', 'utf8')
const android = /versionName\s*=\s*"([^"]+)"/.exec(gradle)
if (!android) problems.push('android/app/build.gradle.kts declares no versionName')
else if (android[1] !== version) problems.push(`android/app/build.gradle.kts has versionName ${android[1]}`)

const ios = readFileSync('ios/project.yml', 'utf8')
const marketing = [...ios.matchAll(/MARKETING_VERSION:\s*'([^']+)'/g)].map(m => m[1])
if (!marketing.length) problems.push('ios/project.yml declares no MARKETING_VERSION')
for (const found of new Set(marketing)) {
  if (found !== version) problems.push(`ios/project.yml has MARKETING_VERSION ${found}`)
}

if (problems.length) {
  console.error(`Tag ${tag} does not match the product version ${version}:`)
  for (const problem of problems) console.error('  ' + problem)
  process.exit(1)
}
console.log(version)
