import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sourceFingerprint, selectFirmware } from './firmware-selection.ts';

test('selects only affected firmware, follows nested shared packages, and retries until publication', () => {
  const root = mkdtempSync(join(tmpdir(), 'firmware-selection-'));
  const entries = ['voice', 'respeaker', 'sensor'].map(name => ({ config: `${name}.yaml`, binary: `${name}.ota.bin`, factory: `${name}.factory.bin`, manifest: `${name}.json`, node: name }));
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  try {
    for (const path of ['configs/common', 'ota/releases', 'factory', 'firmware-versions']) mkdirSync(join(root, path), { recursive: true });
    writeFileSync(join(root, 'configs/common/shared.yaml'), 'globals: []\n');
    writeFileSync(join(root, 'configs/common/wrapper.yaml'), 'packages:\n  sound: !include shared.yaml\n');
    for (const entry of entries) {
      writeFileSync(join(root, `configs/${entry.config}`), entry.node === 'sensor' ? 'sensor: []\n' : 'packages:\n  common: !include common/wrapper.yaml\n');
      writeFileSync(join(root, `ota/releases/${entry.manifest}`), '{}');
      writeFileSync(join(root, `factory/${entry.factory}`), 'factory');
      writeFileSync(join(root, `firmware-versions/${entry.config}.txt`), '2026.10.0');
      writeFileSync(join(root, `firmware-versions/${entry.config}.source-sha256`), sourceFingerprint(entry, read));
    }
    const pending = () => selectFirmware(root, entries, '2026.10.0').map(entry => entry.node);
    assert.deepEqual(pending(), []);
    writeFileSync(join(root, 'configs/voice.yaml'), 'packages:\n  common: !include common/wrapper.yaml\n# voice change\n');
    assert.deepEqual(pending(), ['voice']);
    assert.deepEqual(pending(), ['voice']); // Failed build never advances the fingerprint.
    writeFileSync(join(root, 'firmware-versions/voice.yaml.source-sha256'), sourceFingerprint(entries[0], read));
    assert.deepEqual(pending(), []);
    writeFileSync(join(root, 'configs/common/shared.yaml'), 'globals: []\n# shared change\n');
    assert.deepEqual(pending(), ['voice', 'respeaker']);
    rmSync(join(root, 'factory/sensor.factory.bin'));
    assert.deepEqual(pending(), ['voice', 'respeaker', 'sensor']);
    writeFileSync(join(root, 'factory/sensor.factory.bin'), 'factory');
    assert.equal(selectFirmware(root, entries, '2026.10.1').length, 3);
    assert.equal(selectFirmware(root, entries, '2026.10.0', true).length, 3);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('include cycles terminate and missing or unsupported dependencies fail safely', () => {
  const entry = { config: 'one.yaml', binary: 'one.ota.bin', factory: 'one.factory.bin', manifest: 'one.json', node: 'one' };
  assert.equal(sourceFingerprint(entry, () => 'package: !include one.yaml').length, 64);
  assert.throws(() => sourceFingerprint(entry, () => 'package: !include ../outside.yaml'), /outside configs/);
  assert.throws(() => sourceFingerprint(entry, () => 'package: !include ${dynamic}.yaml'), /Unsupported include/);
});

test('pinned compiler does not rebuild solely for a newer upstream release', () => {
  const root = mkdtempSync(join(tmpdir(), 'firmware-pin-'));
  const entry = { config: 'panel.yaml', binary: 'panel.ota.bin', factory: 'panel.factory.bin', manifest: 'panel.json', node: 'panel', compiler: '2026.10.2' };
  try {
    for (const path of ['configs', 'ota/releases', 'factory', 'firmware-versions']) mkdirSync(join(root,path), {recursive:true});
    writeFileSync(join(root,'configs/panel.yaml'),'sensor: []\n');
    writeFileSync(join(root,'ota/releases/panel.json'),'{}');
    writeFileSync(join(root,'factory/panel.factory.bin'),'factory');
    writeFileSync(join(root,'firmware-versions/panel.yaml.txt'),'2026.10.2');
    writeFileSync(join(root,'firmware-versions/panel.yaml.source-sha256'),sourceFingerprint(entry,p=>readFileSync(join(root,p),'utf8')));
    assert.deepEqual(selectFirmware(root,[entry],'2026.11.0'),[]);
    writeFileSync(join(root,'configs/panel.yaml'),'sensor: []\n# changed\n');
    assert.deepEqual(selectFirmware(root,[entry],'2026.11.0'),[entry]);
  } finally {rmSync(root,{recursive:true,force:true});}
});
