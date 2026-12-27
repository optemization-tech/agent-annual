import { render } from './story.mjs';

import { demo, sparse, long, unrated } from './demo-data.mjs';

const mode = new URLSearchParams(location.search).get('fixture');
render(document.querySelector('#app'), mode === 'sparse' ? sparse : mode === 'long' ? long : mode === 'unrated' ? unrated : demo);
