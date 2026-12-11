package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.NotificationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UnreadCountResponse;
import ma.moroccotravel.api.service.NotificationService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Notifications de l'utilisateur connecté (lecture seule, hormis le marquage comme lues). */
@RestController
@RequestMapping("/api/users/me/notifications")
public class NotificationController {

    private final NotificationService service;

    public NotificationController(NotificationService service) {
        this.service = service;
    }

    /** ?unreadOnly=true pour les seules non lues ; plus récentes d'abord. */
    @GetMapping
    public PageResponse<NotificationResponse> findMine(@AuthenticationPrincipal Jwt jwt,
                                                       @RequestParam(defaultValue = "false") boolean unreadOnly,
                                                       @PageableDefault(size = PageDefaults.SIZE) Pageable pageable) {
        return service.findMine(CurrentUser.id(jwt), unreadOnly, pageable);
    }

    @GetMapping("/unread-count")
    public UnreadCountResponse unreadCount(@AuthenticationPrincipal Jwt jwt) {
        return service.unreadCount(CurrentUser.id(jwt));
    }

    @PostMapping("/{id}/read")
    public NotificationResponse markAsRead(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.markAsRead(CurrentUser.id(jwt), id);
    }

    @PostMapping("/read-all")
    public UnreadCountResponse markAllAsRead(@AuthenticationPrincipal Jwt jwt) {
        return service.markAllAsRead(CurrentUser.id(jwt));
    }
}
