(() => {
  const installButton = document.querySelector('#install-app');
  let installPrompt;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
  });

  window.addEventListener('appinstalled', clearInstallPrompt);

  function clearInstallPrompt() {
    installPrompt = undefined;
    installButton.hidden = true;
  }

  installButton.addEventListener('click', async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    clearInstallPrompt();

    try {
      await prompt.prompt();
    } catch (error) {
      console.warn('Could not open the app installation prompt:', error);
    }
  });

  if (window.isSecureContext && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(error => {
      console.warn('Could not enable offline access:', error);
    });
  }
})();
