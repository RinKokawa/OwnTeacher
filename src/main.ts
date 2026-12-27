import { createApp } from 'vue'
import App from './App.vue'
import './theme.css'
import './style.css'
import 'katex/dist/katex.min.css'
const reader = (window as Window & { __OT_READER__?: string }).__OT_READER__
if (reader) {
  void import('./components/Reader.vue').then(({ default: Reader }) => createApp(Reader, { reader }).mount('#app'))
} else createApp(App).mount('#app')
import './study.css'
import './learning.css'
