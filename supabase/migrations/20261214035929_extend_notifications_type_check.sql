-- Keep social and Orchi Market notification events compatible in the shared notifications table.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array[
    'follow',
    'like',
    'comment',
    'reply',
    'friend_request',
    'exchange_proposal',
    'exchange_accepted',
    'exchange_declined',
    'exchange_dispatched',
    'exchange_completed',
    'exchange_cancelled',
    'message',
    'exchange_report_update'
  ]::text[]));
