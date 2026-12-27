import html2canvas from 'html2canvas';

async function capture(screen) {
  return html2canvas(screen, {
    backgroundColor: '#19191e',
    logging: false,
    allowTaint: false,
    useCORS: false,
    onclone: (document, screenClone) => {
      screenClone.classList.add('aa-export');
    },
    scale: Math.min(2, 3200 / Math.max(screen.offsetWidth, screen.offsetHeight)),
  });
}

function toPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create PNG.')), 'image/png');
  });
}

function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function copyImage(screen) {
  // Start the clipboard write within the click event, including on Safari.
  const png = capture(screen).then(toPng);
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

export async function downloadImage(screen) {
  save(await toPng(await capture(screen)), 'agent-annual.png');
}

export async function downloadWallpaper(screen) {
  const image = await capture(screen);
  const wallpaper = document.createElement('canvas');
  wallpaper.width = 2560;
  wallpaper.height = 1440;
  const context = wallpaper.getContext('2d');
  context.fillStyle = '#111114';
  context.fillRect(0, 0, wallpaper.width, wallpaper.height);
  const scale = Math.min(2320 / image.width, 1200 / image.height);
  const width = scale * image.width;
  const height = scale * image.height;
  context.drawImage(image, (wallpaper.width - width) / 2, (wallpaper.height - height) / 2, width, height);
  save(await toPng(wallpaper), 'agent-annual-wallpaper.png');
}
