/** Internal notifications of the signed-in user (`NotificationResponse` record), created by business events only. */
export type NotificationType = 'RESERVATION_CONFIRMED' | 'RESERVATION_REJECTED' | 'REVIEW_HIDDEN';

export interface AppNotification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  /** Reservation the notification is about (reservation decisions); null otherwise. */
  reservationId: number | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

/** `UnreadCountResponse` */
export interface UnreadCount {
  unread: number;
}
