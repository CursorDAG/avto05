import { ModerationQueue } from './_components/ModerationQueue';
import { ModerationStats } from './_components/ModerationStats';

export default function ModerationPage() {
  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-semibold">Модерация объявлений</h2>
      <ModerationStats />
      <ModerationQueue />
    </div>
  );
}
