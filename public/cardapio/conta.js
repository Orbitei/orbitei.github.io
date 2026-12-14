/*
 * Conta OPCIONAL do comprador no catálogo (Google ou e-mail e senha).
 * Este arquivo só é carregado quando a pessoa toca em "Entrar" (ou quando já entrou antes neste aparelho):
 * quem pede sem conta nunca baixa o Firebase. A versão do SDK é a mesma do package.json (tests/conta.test.ts confere).
 * Os dados (perfil e pedidos) vão pela API REST do Firestore com o token do login; quem protege é o firestore.rules.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js';
import {
  getAuth,
  onIdTokenChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';

const cfg = window.ORBITEI || {};
// app com nome próprio: o login do comprador fica separado do login da equipe no painel (mesmo site, outra gaveta)
const app = initializeApp({ apiKey: cfg.chave, authDomain: cfg.dominio || cfg.projeto + '.firebaseapp.com', projectId: cfg.projeto, appId: cfg.app || undefined }, 'comprador');
const auth = getAuth(app);
auth.languageCode = 'pt-BR';

let token = '';
let tokenEm = 0;
let atual = null;
const ouvintes = [];

function quem(u) {
  if (!u) return null;
  const google = u.providerData.some((p) => p.providerId === 'google.com');
  return { uid: u.uid, email: (u.email || '').toLowerCase(), nome: u.displayName || '', verificado: !!u.emailVerified || google, google };
}

onIdTokenChanged(auth, async (u) => {
  atual = quem(u);
  token = u ? await u.getIdToken().catch(() => '') : '';
  tokenEm = Date.now();
  ouvintes.forEach((cb) => cb(atual));
});

window.CardapioConta = {
  aoMudar(cb) {
    ouvintes.push(cb);
  },
  atual: () => atual,
  /** token guardado, se ainda vale (o SDK renova sozinho; 50 min de folga dentro da 1 h do token) */
  tokenJa: () => (token && Date.now() - tokenEm < 50 * 60e3 ? token : ''),
  token: () => (auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve('')),
  async google() {
    const prov = new GoogleAuthProvider();
    prov.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, prov);
    } catch (e) {
      const code = (e && e.code) || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, prov);
      else throw e;
    }
  },
  entrar: (email, senha) => signInWithEmailAndPassword(auth, email.trim(), senha),
  async criar(email, senha, nome) {
    const c = await createUserWithEmailAndPassword(auth, email.trim(), senha);
    if (nome && nome.trim()) await updateProfile(c.user, { displayName: nome.trim().slice(0, 80) });
    await sendEmailVerification(c.user);
  },
  esqueci: (email) => sendPasswordResetEmail(auth, email.trim()),
  reenviar: () => (auth.currentUser ? sendEmailVerification(auth.currentUser) : Promise.resolve()),
  /** depois de clicar no link do e-mail: confere de novo e renova o token (as regras leem email_verified do token) */
  async conferir() {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    if (!u.emailVerified) return false;
    token = await u.getIdToken(true);
    tokenEm = Date.now();
    atual = quem(u);
    ouvintes.forEach((cb) => cb(atual));
    return true;
  },
  sair: () => signOut(auth),
};
// avisa o catálogo só depois de saber se já havia alguém logado neste aparelho (sem piscar "Entrar")
await auth.authStateReady().catch(() => {});
atual = quem(auth.currentUser);
window.dispatchEvent(new Event('cardapio-conta-pronta'));
