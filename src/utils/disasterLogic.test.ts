import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDisasterQuery,
  getOfflineSafetyProtocol,
  sanitizeForSpeech,
  resolveVoiceOption,
  validatePrompt,
  DEFAULT_VOICE_ID,
  HELPLINE_DIRECTORY,
  INITIAL_WELCOME_MESSAGE,
  VOICE_CATALOG,
} from './disasterLogic';

test('validatePrompt rejects empty whitespace and trims valid queries', () => {
  assert.deepEqual(validatePrompt('   '), {
    valid: false,
    text: '',
    error: 'Please enter an emergency question first.',
  });

  const withPhoto = validatePrompt('   ', true);
  assert.equal(withPhoto.valid, true);
  assert.match(withPhoto.text, /photo/i);

  const ok = validatePrompt('  Flood safety steps?  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.text, 'Flood safety steps?');
});

test('validatePrompt enforces 1200 character maximum', () => {
  const longText = 'a'.repeat(1300);
  const res = validatePrompt(longText);
  assert.equal(res.valid, false);
  assert.equal(res.text.length, 1200);
});

test('classifyDisasterQuery detects Hindi, Hinglish, and English hazards', () => {
  assert.equal(classifyDisasterQuery('बाढ़ में क्या करें?'), 'flood');
  assert.equal(classifyDisasterQuery('baadh se kaise bache'), 'flood');
  assert.equal(classifyDisasterQuery('Earthquake safety tips'), 'earthquake');
  assert.equal(classifyDisasterQuery('भूकंप आने पर क्या करें'), 'earthquake');
  assert.equal(classifyDisasterQuery('Building mein aag lag gayi hai'), 'fire');
  assert.equal(classifyDisasterQuery('Heavy rain and lightning outside'), 'rain_storm');
  assert.equal(classifyDisasterQuery('Gomti river water level today'), 'gomti_river');
  assert.equal(classifyDisasterQuery('Need emergency helpline 112'), 'helpline');
  assert.equal(classifyDisasterQuery('Namaste'), 'greeting');
  assert.equal(classifyDisasterQuery('How to prepare an emergency kit?'), 'general');
});

test('getOfflineSafetyProtocol never fabricates Gomti River live readings', () => {
  const hinglishReply = getOfflineSafetyProtocol('Gomti river ka level kya hai?', 'hinglish');
  assert.match(hinglishReply, /connected nahi hain/i);
  assert.match(hinglishReply, /112/);

  const englishReply = getOfflineSafetyProtocol('What is the Gomti water level?', 'english');
  assert.match(englishReply, /not connected/i);
  assert.match(englishReply, /112/);
});

test('getOfflineSafetyProtocol includes 112 helpline on emergency categories', () => {
  assert.match(getOfflineSafetyProtocol('flood', 'auto'), /112/);
  assert.match(getOfflineSafetyProtocol('fire', 'english'), /112/);
  assert.match(getOfflineSafetyProtocol('earthquake', 'english'), /112/);
});

test('sanitizeForSpeech strips markdown, emojis, and collapses newlines', () => {
  const raw = '🚨 **FLOOD SAFETY**:\n1. Move up!\n2. Dial `112`';
  const clean = sanitizeForSpeech(raw);
  assert.equal(clean, 'FLOOD SAFETY :. 1. Move up!. 2. Dial 112');
});

test('welcome message introduces Iconic AI created by Akarshit Dixit and voice catalog uses licensed Gemini voices', () => {
  assert.match(INITIAL_WELCOME_MESSAGE, /ICONIC AI/i);
  assert.match(INITIAL_WELCOME_MESSAGE, /Akarshit Dixit/i);
  assert.match(getOfflineSafetyProtocol('namaste', 'hinglish'), /Akarshit Dixit/i);
  assert.equal(HELPLINE_DIRECTORY[0].number, '112');
  assert.equal(DEFAULT_VOICE_ID, 'Charon');
  assert.equal(VOICE_CATALOG[0].voice_id, 'Charon');
  assert.equal(VOICE_CATALOG.some((v) => /amitabh/i.test(v.voice_id) || /amitabh/i.test(v.name)), false);
  assert.ok(VOICE_CATALOG.some((v) => v.voice_id === 'Kore'));
  assert.equal(resolveVoiceOption('unknown-id').voice_id, 'Charon');
  assert.equal(resolveVoiceOption('Kore').voice_id, 'Kore');
});
