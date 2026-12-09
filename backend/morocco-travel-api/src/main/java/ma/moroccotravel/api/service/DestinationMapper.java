package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.DestinationPayload;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.entity.Destination;
import org.springframework.stereotype.Component;

/** Conversion entre l'entité JPA et les DTO de l'API. */
@Component
public class DestinationMapper {

    public Destination toEntity(DestinationPayload payload) {
        Destination destination = new Destination();
        updateEntity(destination, payload);
        return destination;
    }

    public void updateEntity(Destination destination, DestinationPayload payload) {
        destination.setName(payload.name().trim());
        destination.setDescription(payload.description().trim());
        destination.setCity(payload.city().trim());
        destination.setRegion(payload.region().trim());
        destination.setCategory(payload.category());
        destination.setImageUrl(payload.imageUrl());
        destination.setLatitude(payload.latitude());
        destination.setLongitude(payload.longitude());
    }

    public DestinationResponse toResponse(Destination destination) {
        return new DestinationResponse(
                destination.getId(),
                destination.getName(),
                destination.getDescription(),
                destination.getCity(),
                destination.getRegion(),
                destination.getCategory(),
                destination.getImageUrl(),
                destination.getLatitude(),
                destination.getLongitude(),
                destination.getCreatedAt(),
                destination.getUpdatedAt()
        );
    }
}
