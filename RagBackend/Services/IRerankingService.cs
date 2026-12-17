using System.Threading.Tasks;

public interface IRerankingService
{
    Task<List<RerankedResult>> RerankAsync(string query, List<RerankedResult> candidates, int topN = 5);
}

public record RerankedResult(string Id, double Score, Dictionary<string, object> Metadata, double RerankScore = 0);