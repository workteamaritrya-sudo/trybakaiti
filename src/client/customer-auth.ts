(() => {
  const loginForm = document.getElementById('tb-customer-login-form') as HTMLFormElement | null;
  const registerForm = document.getElementById('tb-customer-register-form') as HTMLFormElement | null;
  const message = document.getElementById('tb-customer-auth-message');
  if (!loginForm || !registerForm || !message) return;

  const showError = (error: unknown) => {
    message.className = 'alert alert-err';
    message.textContent = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
    message.style.display = 'block';
  };
  const destination = () => {
    const next = loginForm.dataset.next || '/account';
    return next.startsWith('/') && !next.startsWith('//') ? next : '/account';
  };
  const post = async (form: HTMLFormElement, action: 'login' | 'register') => {
    message.style.display = 'none';
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const priorLabel = button?.textContent || '';
    if (button) { button.disabled = true; button.textContent = action === 'login' ? 'Signing in…' : 'Creating account…'; }
    try {
      const fields = Object.fromEntries(new FormData(form).entries());
      const response = await fetch(`/api/customer-auth/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not sign in.');
      window.location.href = destination();
    } catch (error) {
      showError(error);
      if (button) { button.disabled = false; button.textContent = priorLabel; }
    }
  };
  loginForm.addEventListener('submit', (event) => { event.preventDefault(); void post(loginForm, 'login'); });
  registerForm.addEventListener('submit', (event) => { event.preventDefault(); void post(registerForm, 'register'); });
})();
