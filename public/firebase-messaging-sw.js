importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBuGLNyLQFO67SOitCoZtLTf2QIQnJHEiU',
  authDomain: 'gen-lang-client-0942239949.firebaseapp.com',
  projectId: 'gen-lang-client-0942239949',
  storageBucket: 'gen-lang-client-0942239949.firebasestorage.app',
  messagingSenderId: '612174459048',
  appId: '1:612174459048:web:bbdf49a1ac12e902ea529d',
});

const messaging = firebase.messaging();

// O servidor manda só "data"; quem desenha o aviso é este arquivo.
messaging.onBackgroundMessage((payload) => {
  const { title, body, tag } = payload.data || {};
  return self.registration.showNotification(title || 'General Valente', {
    body: body || '',
    icon: '/img/icone-192.png',
    badge: '/img/badge.png',
    tag: tag || 'general-valente',
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const aberto = clients.find((c) => new URL(c.url).origin === self.location.origin);
      return aberto ? aberto.focus() : self.clients.openWindow('/');
    }),
  );
});
