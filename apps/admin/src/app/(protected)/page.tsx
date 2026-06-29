import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@avto05/ui';

export default function DashboardPage() {
  const tiles = [
    { title: 'Очередь модерации', description: '— объявления к проверке' },
    { title: 'Активные пользователи', description: '— онлайн за 24 ч' },
    { title: 'Жалобы', description: '— открытые тикеты' },
    { title: 'Выручка', description: '— за текущий месяц' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Дашборд</h2>
        <p className="mt-1 text-sm text-neutral-500">
          Метрики появятся в треке E (фаза 1).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <Card key={tile.title}>
            <CardHeader>
              <CardTitle className="text-base">{tile.title}</CardTitle>
              <CardDescription>{tile.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold tabular-nums text-neutral-300">—</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
