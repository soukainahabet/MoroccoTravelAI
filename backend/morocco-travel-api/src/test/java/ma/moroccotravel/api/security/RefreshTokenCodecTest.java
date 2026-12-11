package ma.moroccotravel.api.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RefreshTokenCodecTest {

    @Test
    void generate_returnsDistinctUrlSafeTokensOf256Bits() {
        String first = RefreshTokenCodec.generate();
        String second = RefreshTokenCodec.generate();

        assertThat(first).isNotEqualTo(second).hasSize(43).matches("[A-Za-z0-9_-]+");
    }

    @Test
    void hash_isDeterministicSha256Hex() {
        assertThat(RefreshTokenCodec.hash("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
                .isEqualTo(RefreshTokenCodec.hash("abc"));
    }
}
