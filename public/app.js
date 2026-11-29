const $ = (id) => document.getElementById(id);
const form = $('form');
const submit = $('submit');
const errorBox = $('error');
const result = $('result');
const TIMEOUT_MS = 70000; // a API gratuita pode levar ~1 min para acordar

const MESSAGES = {
  400: 'URL inválida ou alias reservado/inválido. Use um link completo (http:// ou https://) e um alias de 4 a 32 caracteres.',
  409: 'Esse alias já está em uso. Escolha outro.',
  429: 'Muitas requisições. Tente novamente em instantes.',
};

function showError(text) {
  result.hidden = true;
  errorBox.textContent = text;
  errorBox.hidden = false;
}

function setLoading(on) {
  submit.disabled = on;
  submit.textContent = on ? 'Encurtando…' : 'Encurtar';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const url = $('url').value.trim();
  const alias = $('alias').value.trim();
  if (!url) return showError('Informe a URL que deseja encurtar.');

  const body = { url };
  if (alias) body.alias = alias;

  setLoading(true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/urls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return showError(MESSAGES[res.status] || 'Algo deu errado. Tente novamente.');
    const data = await res.json();
    const link = $('short');
    link.href = data.shortUrl;
    link.textContent = data.shortUrl;
    $('copy').textContent = 'Copiar';
    result.hidden = false;
  } catch {
    showError('Não foi possível falar com o servidor. Ele pode estar acordando (leva cerca de 1 minuto): tente de novo em instantes.');
  } finally {
    clearTimeout(timer);
    setLoading(false);
  }
});

$('copy').addEventListener('click', async (event) => {
  try {
    await navigator.clipboard.writeText($('short').textContent);
    event.target.textContent = 'Copiado!';
  } catch {
    event.target.textContent = 'Copie manualmente';
  }
});
