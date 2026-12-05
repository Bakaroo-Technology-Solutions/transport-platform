package com.transportplatform.tms.common.security;

import io.jsonwebtoken.io.DeserializationException;
import io.jsonwebtoken.io.Deserializer;
import io.jsonwebtoken.io.SerializationException;
import io.jsonwebtoken.io.Serializer;
import java.io.OutputStream;
import java.io.Reader;
import java.util.Map;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

final class Jackson3JwtCodec implements Serializer<Map<String, ?>>, Deserializer<Map<String, ?>> {

    private static final TypeReference<Map<String, ?>> CLAIMS_TYPE = new TypeReference<>() {};

    private final ObjectMapper objectMapper;

    Jackson3JwtCodec(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public byte[] serialize(Map<String, ?> claims) {
        try {
            return objectMapper.writeValueAsBytes(claims);
        } catch (JacksonException exception) {
            throw new SerializationException("Unable to serialize JWT claims.", exception);
        }
    }

    @Override
    public void serialize(Map<String, ?> claims, OutputStream output) {
        try {
            objectMapper.writeValue(output, claims);
        } catch (JacksonException exception) {
            throw new SerializationException("Unable to serialize JWT claims.", exception);
        }
    }

    @Override
    public Map<String, ?> deserialize(byte[] bytes) {
        try {
            return objectMapper.readValue(bytes, CLAIMS_TYPE);
        } catch (JacksonException exception) {
            throw new DeserializationException("Unable to deserialize JWT claims.", exception);
        }
    }

    @Override
    public Map<String, ?> deserialize(Reader reader) {
        try {
            return objectMapper.readValue(reader, CLAIMS_TYPE);
        } catch (JacksonException exception) {
            throw new DeserializationException("Unable to deserialize JWT claims.", exception);
        }
    }
}
