import MentaiCalculator from '@/components/MentaiCalculator';
import { loadFinalHppConfig, loadMentaiRecipe } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function MentaiPage() {
  const [recipe, finalHppConfig] = await Promise.all([loadMentaiRecipe(), loadFinalHppConfig()]);
  return <MentaiCalculator initialRecipe={recipe} initialFinalHppConfig={finalHppConfig} />;
}
