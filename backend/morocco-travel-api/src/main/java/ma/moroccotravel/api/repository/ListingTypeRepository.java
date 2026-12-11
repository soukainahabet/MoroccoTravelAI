package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Listing;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.NoRepositoryBean;

import java.util.Optional;

/** Opérations communes aux repositories d'un type de service touristique (hébergement, restaurant...). */
@NoRepositoryBean
public interface ListingTypeRepository<E extends Listing> extends JpaRepository<E, Long>, JpaSpecificationExecutor<E> {

    /** Charge la destination dans la même requête : pas de N+1 lors de la conversion en DTO. */
    @Override
    @EntityGraph(attributePaths = "destination")
    Page<E> findAll(Specification<E> spec, Pageable pageable);

    @EntityGraph(attributePaths = "destination")
    Optional<E> findWithDestinationById(Long id);
}
