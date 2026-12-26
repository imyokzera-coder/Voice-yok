import 'react-native-get-random-values';
import '@bacons/text-decoder/install';

// Полифилл для addEventListener (только если его нет)
if (typeof window !== 'undefined' && !window.addEventListener) {
  window.addEventListener = () => {};
  window.removeEventListener = () => {};
}

import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
