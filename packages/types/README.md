# @avto05/types

DTO-типы, автогенерированные через `z.infer<typeof X>` из `@avto05/validators`.

**Принцип: types follow validators.** Никаких ручных интерфейсов — изменение
схемы автоматически меняет тип. Если нужного DTO здесь нет — добавьте Zod-схему
в `@avto05/validators`, затем `z.infer` сюда.
