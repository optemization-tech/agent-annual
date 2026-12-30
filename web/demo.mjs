import { render } from './story.mjs';

import * as fixtures from './demo-data.mjs';

const mode = new URLSearchParams(location.search).get('fixture');
render(document.querySelector('#app'), fixtures[mode] ?? fixtures.demo);
