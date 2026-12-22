# Install script for directory: /home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml

# Set the install prefix
if(NOT DEFINED CMAKE_INSTALL_PREFIX)
  set(CMAKE_INSTALL_PREFIX "/tmp/claude-0/s/855018549217/scratchpad/emsdk/upstream/emscripten/cache/sysroot")
endif()
string(REGEX REPLACE "/$" "" CMAKE_INSTALL_PREFIX "${CMAKE_INSTALL_PREFIX}")

# Set the install configuration name.
if(NOT DEFINED CMAKE_INSTALL_CONFIG_NAME)
  if(BUILD_TYPE)
    string(REGEX REPLACE "^[^A-Za-z0-9_]+" ""
           CMAKE_INSTALL_CONFIG_NAME "${BUILD_TYPE}")
  else()
    set(CMAKE_INSTALL_CONFIG_NAME "Release")
  endif()
  message(STATUS "Install configuration: \"${CMAKE_INSTALL_CONFIG_NAME}\"")
endif()

# Set the component getting installed.
if(NOT CMAKE_INSTALL_COMPONENT)
  if(COMPONENT)
    message(STATUS "Install component: \"${COMPONENT}\"")
    set(CMAKE_INSTALL_COMPONENT "${COMPONENT}")
  else()
    set(CMAKE_INSTALL_COMPONENT)
  endif()
endif()

# Is this installation the result of a crosscompile?
if(NOT DEFINED CMAKE_CROSSCOMPILING)
  set(CMAKE_CROSSCOMPILING "TRUE")
endif()

# Set default install directory permissions.
if(NOT DEFINED CMAKE_OBJDUMP)
  set(CMAKE_OBJDUMP "/usr/bin/llvm-objdump")
endif()

if(NOT CMAKE_INSTALL_LOCAL_ONLY)
  # Include the install script for the subdirectory.
  include("/home/user/ayman/koran-app/tools/test-space/wasm/.cache/build-v1.9.6-mt/ggml/src/cmake_install.cmake")
endif()

if(CMAKE_INSTALL_COMPONENT STREQUAL "Unspecified" OR NOT CMAKE_INSTALL_COMPONENT)
  file(INSTALL DESTINATION "${CMAKE_INSTALL_PREFIX}/lib" TYPE STATIC_LIBRARY FILES "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/build-v1.9.6-mt/ggml/src/libggml.a")
endif()

if(CMAKE_INSTALL_COMPONENT STREQUAL "Unspecified" OR NOT CMAKE_INSTALL_COMPONENT)
  file(INSTALL DESTINATION "${CMAKE_INSTALL_PREFIX}/include" TYPE FILE FILES
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-cpu.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-alloc.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-backend.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-blas.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-cann.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-cpp.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-cuda.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-opt.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-metal.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-rpc.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-virtgpu.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-sycl.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-vulkan.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-webgpu.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-zendnn.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/ggml-openvino.h"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/whisper.cpp-v1.9.6-mt/ggml/include/gguf.h"
    )
endif()

if(CMAKE_INSTALL_COMPONENT STREQUAL "Unspecified" OR NOT CMAKE_INSTALL_COMPONENT)
  file(INSTALL DESTINATION "${CMAKE_INSTALL_PREFIX}/lib" TYPE STATIC_LIBRARY FILES "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/build-v1.9.6-mt/ggml/src/libggml-base.a")
endif()

if(CMAKE_INSTALL_COMPONENT STREQUAL "Unspecified" OR NOT CMAKE_INSTALL_COMPONENT)
  file(INSTALL DESTINATION "${CMAKE_INSTALL_PREFIX}/lib/cmake/ggml" TYPE FILE FILES
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/build-v1.9.6-mt/ggml/ggml-config.cmake"
    "/home/user/ayman/koran-app/tools/test-space/wasm/.cache/build-v1.9.6-mt/ggml/ggml-config-version.cmake"
    )
endif()

