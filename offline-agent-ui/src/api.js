export const sendChatRequest = async (message, history, file) => {
  const formData = new FormData();
  formData.append('message', message);
  formData.append('history', JSON.stringify(
    history.slice(-20).map(({ role, content }) => ({ role, content })),
  ));
  if (file) {
    formData.append('file', file);
  }

  const response = await fetch('/api/chat', {
    method: 'POST',
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}.`);
  }
  return data;
};