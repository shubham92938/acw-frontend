export function fileProblem(file, category) {
  if (!file) return 'Choose a file to add.';
  if (!['image/jpeg','image/png','application/pdf'].includes(file.type)) return 'Choose a JPG, PNG or PDF file.';
  if (file.size > 5*1024*1024) return 'The file must be 5 MB or smaller.';
  if (category === 'House image' && !file.type.startsWith('image/')) return 'A house image must be JPG or PNG.';
  return '';
}
