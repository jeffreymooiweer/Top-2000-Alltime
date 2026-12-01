import { handleRequest } from '../server/api.js';

export default {
  fetch(request) {
    return handleRequest(request);
  },
};
