import { useEffect } from 'preact/hooks';
import { useRoute } from './router';
import { HostScreen } from './screens/HostScreen';
import { PhoneScreen } from './screens/PhoneScreen';
import { AssetPreview } from './screens/AssetPreview';

export function App() {
  const route = useRoute();
  useEffect(() => {
    document.body.dataset.route = route;
  }, [route]);
  if (route === 'host') return <HostScreen />;
  if (route === 'assets') return <AssetPreview />;
  return <PhoneScreen />;
}
