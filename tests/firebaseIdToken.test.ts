import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyFirebaseIdToken } from '../api/firebaseAdmin.ts';

// Regressão 27/12/2026: botão Simular recuperação Brendi com sessão admin
// válida retornava "Autenticação necessária." porque firebase-admin/auth
// quebra ao carregar no servidor publicado (jwks-rsa -> jose,
// ERR_REQUIRE_ESM). A verificação direta não pode aceitar token inválido.
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const certPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
const PROJECT = 'lucro-facil-28aaf';
const NOW = 1_800_000_000;

function makeToken(payloadOverrides: Record<string, unknown> = {}, signKey = privateKey) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-kid', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    aud: PROJECT,
    iss: `https://securetoken.google.com/${PROJECT}`,
    sub: 'admin-uid',
    email: 'espacocarreiro@gmail.com',
    email_verified: true,
    iat: NOW - 60,
    exp: NOW + 3600,
    ...payloadOverrides,
  })).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${signer.sign(signKey).toString('base64url')}`;
}

const fetchCerts = async () =>
  new Response(JSON.stringify({ 'test-kid': certPem }), {
    status: 200,
    headers: { 'cache-control': 'max-age=3600' },
  });

describe('verifyFirebaseIdToken (sem firebase-admin/auth)', () => {
  it('aceita token válido do projeto', async () => {
    const decoded = await verifyFirebaseIdToken(makeToken(), PROJECT, fetchCerts as any, NOW);
    assert.equal(decoded.uid, 'admin-uid');
    assert.equal(decoded.email, 'espacocarreiro@gmail.com');
  });

  it('recusa token expirado, de outro projeto e com assinatura errada', async () => {
    await assert.rejects(verifyFirebaseIdToken(makeToken({ exp: NOW - 1 }), PROJECT, fetchCerts as any, NOW));
    await assert.rejects(verifyFirebaseIdToken(makeToken({ aud: 'outro-projeto' }), PROJECT, fetchCerts as any, NOW));
    const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    await assert.rejects(verifyFirebaseIdToken(makeToken({}, other.privateKey), PROJECT, fetchCerts as any, NOW));
  });
});
