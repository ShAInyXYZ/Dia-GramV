import { mount } from 'svelte';
import '@xyflow/svelte/dist/style.css';
import 'neuronkit/css';
import 'neuronkit/css/flow.css';
import './app.css';
import { init } from 'neuronkit';
import sprite from '../vendor/neuronkit/icons/icons.svg?url';
import App from './App.svelte';

init(document, { icons: sprite });
mount(App, { target: document.getElementById('app')! });
