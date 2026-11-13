import React from 'react';

// The copied filters only need character icons; the calculator owns image URLs.
export default function SmartImage({ alt = '', ...props }) {
    return <img loading="lazy" decoding="async" alt={alt} {...props} />;
}
