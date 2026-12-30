import html2canvas from 'html2canvas';

async function capture(screen) {
  const phone = innerWidth <= 850;
  // From a desktop, the Annual always exports as one landscape card for posts.
  // The window size here sets the media queries and vw units of the copy.
  const card = !phone && screen.classList.contains('aa-share-card');
  const longest = Math.max(screen.offsetWidth, screen.offsetHeight);
  return html2canvas(screen, {
    backgroundColor: '#19191e',
    logging: false,
    allowTaint: false,
    useCORS: false,
    ...(card ? { windowWidth: 1280, windowHeight: 800 } : {}),
    onclone: (document, screenClone) => {
      screenClone.classList.add('aa-export');
      if (card) screenClone.classList.add('aa-landscape');
    },
    scale: card ? 2 : phone ? Math.min(3, 3240 / longest) : Math.min(2, 3200 / longest),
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
