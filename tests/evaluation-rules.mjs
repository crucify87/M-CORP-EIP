// Runs Firebase's rules simulator with mocked profiles; writes no evaluation data.
// Requires a current Firebase CLI login (run firebase deploy/login first).
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const config = JSON.parse(readFileSync(join(homedir(), '.config/configstore/firebase-tools.json'), 'utf8'));
const profileMock = active => [{ function: 'get', args: [{ anyValue: {} }], result: { value: { data: { name: '테스트 직원', role: 'employee', active } } } }];
const path = '/databases/(default)/documents/employeeEvaluations/simulator-only';
const auth = { uid: 'test-employee', token: {} };
const cases = [
  { name: 'anonymous cannot read results', expectation: 'DENY', request: { path, method: 'get', auth: null } },
  { name: 'all active employees can read results', expectation: 'ALLOW', request: { path, method: 'get', auth }, functionMocks: profileMock(true) },
  { name: 'active employees can list all results', expectation: 'ALLOW', request: { path, method: 'list', auth }, functionMocks: profileMock(true) },
  { name: 'inactive employees cannot read results', expectation: 'DENY', request: { path, method: 'get', auth }, functionMocks: profileMock(false) },
  { name: 'employees cannot edit another authors evaluation', expectation: 'DENY', request: { path, method: 'update', auth, resource: { data: {} } }, resource: { data: { evaluatorUid: 'another-employee' } }, functionMocks: profileMock(true) },
  { name: 'anonymous cannot create an evaluation', expectation: 'DENY', request: { path, method: 'create', auth: null, resource: { data: {} } } },
  { name: 'deletion is not allowed', expectation: 'DENY', request: { path, method: 'delete', auth }, functionMocks: profileMock(true) },
];
const response = await fetch('https://firebaserules.googleapis.com/v1/projects/m-corp-eip-crucify87:test', {
  method: 'POST', headers: { Authorization: `Bearer ${config.tokens.access_token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }] }, testSuite: { testCases: cases.map(({name, ...test}) => test) } }),
});
const result = await response.json();
if (!response.ok) throw new Error(JSON.stringify(result.error));
assert.equal(result.testResults?.length, cases.length);
result.testResults.forEach((test, index) => {
  console.log(`${test.state}: ${cases[index].name}`);
  if (test.state !== 'SUCCESS') console.log(JSON.stringify(test));
  assert.equal(test.state, 'SUCCESS');
});
