declare module 'node-forge' {
  namespace pki {
    interface PublicKey {
      encrypt(data: string, encoding?: string, options?: EncryptOptions): string;
      decrypt(data: string, encoding?: string, options?: EncryptOptions): string;
      n: BigInteger;
      e: BigInteger;
    }

    interface PrivateKey {
      decrypt(data: string, encoding?: string, options?: EncryptOptions): string;
      encrypt(data: string, encoding?: string, options?: EncryptOptions): string;
      n: BigInteger;
      e: BigInteger;
      d: BigInteger;
      p: BigInteger;
      q: BigInteger;
      dP: BigInteger;
      dQ: BigInteger;
      qInv: BigInteger;
    }

    interface EncryptOptions {
      md?: md.MessageDigest;
      mgf1?: {
        md: md.MessageDigest;
      };
    }

    function publicKeyFromPem(pem: string): PublicKey;
    function privateKeyFromPem(pem: string): PrivateKey;
    function publicKeyToPem(key: PublicKey): string;
    function privateKeyToPem(key: PrivateKey): string;
  }

  namespace md {
    interface MessageDigest {
      update(data: string, encoding?: string): MessageDigest;
      digest(): util.ByteBuffer;
    }

    namespace sha256 {
      function create(): MessageDigest;
    }
  }

  namespace util {
    interface ByteBuffer {
      bytes: string;
      length(): number;
    }

    function encode64(data: string): string;
    function decode64(data: string): string;
    function bytesToHex(bytes: string): string;
    function hexToBytes(hex: string): string;
  }

  namespace BigInteger {
    // placeholder
  }

  interface BigInteger {
    toString(radix?: number): string;
  }
}

export default forge;
