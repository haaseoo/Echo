import { useRouter } from 'expo-router';
import { FileText, MapPin, ShieldCheck } from 'lucide-react-native';

import { Card, Row, SettingsScreen } from '@/components/settings';
import { POLICY_DOCS } from '@/lib/policy-docs';

const ICONS = { terms: FileText, privacy: ShieldCheck, location: MapPin, licenses: FileText };

export default function PoliciesScreen() {
  const router = useRouter();
  return (
    <SettingsScreen title="약관 및 정책">
      <Card>
        {POLICY_DOCS.map((doc, index) => (
          <Row
            key={doc.id}
            icon={ICONS[doc.id]}
            title={doc.title}
            divider={index < POLICY_DOCS.length - 1}
            onPress={() => router.push({ pathname: '/settings/policy', params: { doc: doc.id } })}
          />
        ))}
      </Card>
    </SettingsScreen>
  );
}
