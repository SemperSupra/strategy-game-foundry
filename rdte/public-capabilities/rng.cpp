#include "core/rng.hpp"
#include <cinttypes>
#include <cstdio>
int main() {
    for (uint64_t seed : {1ull, 42ull, 20261211ull}) {
        opense4::Rng rng(seed);
        for (int i=0; i<128; ++i) {
            const auto v = rng.next();
            const auto n = rng.below(37);
            std::printf("%" PRIu64 ":%" PRIu64 "\n", v, n);
        }
    }
}
