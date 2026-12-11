package ma.moroccotravel.api.controller;

import jakarta.validation.Valid;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateUserRolesRequest;
import ma.moroccotravel.api.dto.UpdateUserStatusRequest;
import ma.moroccotravel.api.dto.UserResponse;
import ma.moroccotravel.api.service.UserService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administration des comptes (rôle ADMIN, cf. SecurityConfig). */
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private static final int DEFAULT_PAGE_SIZE = 10;

    private final UserService userService;

    public AdminUserController(UserService userService) {
        this.userService = userService;
    }

    /** Liste paginée : ?page=0&size=10&sort=email,asc (tri par défaut : email). */
    @GetMapping
    public PageResponse<UserResponse> findAll(@PageableDefault(size = DEFAULT_PAGE_SIZE) Pageable pageable) {
        return userService.findAll(pageable);
    }

    @GetMapping("/{id}")
    public UserResponse findById(@PathVariable Long id) {
        return userService.findById(id);
    }

    @PutMapping("/{id}/roles")
    public UserResponse updateRoles(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                    @Valid @RequestBody UpdateUserRolesRequest request) {
        return userService.updateRoles(CurrentUser.id(jwt), id, request);
    }

    @PutMapping("/{id}/status")
    public UserResponse updateStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id,
                                     @Valid @RequestBody UpdateUserStatusRequest request) {
        return userService.updateStatus(CurrentUser.id(jwt), id, request.enabled());
    }
}
