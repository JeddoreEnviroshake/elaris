import config from './playwright.config';
export default {...config, outputDir:'test-results/district-check',webServer:{command:'node node_modules/vite/bin/vite.js --configLoader runner --host 127.0.0.1 --port 5295 --strictPort',url:'http://127.0.0.1:5295'},projects:[{name:'dev-chrome',use:{baseURL:'http://127.0.0.1:5295'}}]};
