// The website demo build (SOW-0067) runs Vite in mode `demo`; every other build and the tests leave this false.
export const IS_DEMO = import.meta.env.MODE === 'demo';

// The website's install section, which the demo banner links to (decision 9A).
export const INSTALL_URL = 'https://jobtrack.kapantzakis.gr/#install';
