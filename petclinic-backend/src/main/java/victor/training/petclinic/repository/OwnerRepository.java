package victor.training.petclinic.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import victor.training.petclinic.model.Owner;

public interface OwnerRepository extends Repository<Owner, Integer> {

    @Query("""
        SELECT DISTINCT o FROM Owner o
        LEFT JOIN FETCH o.pets p LEFT JOIN FETCH p.visits
        WHERE LOWER(o.firstName)  LIKE %:q%
           OR LOWER(o.lastName)   LIKE %:q%
           OR LOWER(o.address)    LIKE %:q%
           OR LOWER(o.city)       LIKE %:q%
           OR LOWER(o.telephone)  LIKE %:q%
           OR EXISTS (SELECT 1 FROM Pet pp WHERE pp.owner = o AND LOWER(pp.name) LIKE %:q%)
        """)
    List<Owner> searchByQuery(String q);

    Optional<Owner> findById(int id);

    @Query("SELECT o FROM Owner o LEFT JOIN FETCH o.pets WHERE o.id = :id")
    Optional<Owner> findByIdFetchingPets(int id);

    Owner save(Owner owner);

    void delete(Owner owner);

    long count();

}
